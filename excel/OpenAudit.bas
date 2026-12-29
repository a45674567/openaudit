Attribute VB_Name = "OpenAudit"
Option Explicit

' Invoke manually from a selected Testing row. The add-in never opens an
' external link or writes to the engagement or to the exported workpaper.
Public Sub OpenAuditFindEvidence()
    On Error GoTo InvalidExport
    If TypeName(Selection) <> "Range" Then GoTo InvalidExport
    Dim paper As Workbook, current As Worksheet, evidence As Worksheet
    Set paper = ActiveWorkbook
    Set current = ActiveSheet
    If current.Name <> "Testing" Or ActiveCell.Row < 2 Then GoTo InvalidExport
    If current.Range("A1").Value2 <> "ID" Then GoTo InvalidExport
    Set evidence = paper.Worksheets("Evidence")
    If evidence.Range("A1").Value2 <> "Row" Or evidence.Range("G1").Value2 <> "Fingerprint" Then GoTo InvalidExport
    Dim key As String, last As Long, r As Long
    key = CStr(current.Cells(ActiveCell.Row, 1).Value2)
    If Len(key) <> 36 Then GoTo InvalidExport
    last = evidence.Cells(evidence.Rows.Count, 1).End(xlUp).Row
    For r = 2 To last
        If CStr(evidence.Cells(r, 1).Value2) = key Then
            Application.Goto evidence.Cells(r, 2), True
            Exit Sub
        End If
    Next
    MsgBox "No linked evidence for this transaction.", vbInformation, "OpenAudit"
    Exit Sub
InvalidExport:
    MsgBox "Select one data row on Testing in an OpenAudit workbook.", vbExclamation, "OpenAudit"
End Sub

' Refreshable formula scoped to the caller workbook, including multiple links.
Public Function OpenAuditSource(ByVal RowID As String, Optional ByVal Item As Long = 1) As Variant
    On Error GoTo Missing
    Application.Volatile
    If Item < 1 Or Len(RowID) <> 36 Then GoTo Missing
    Dim ws As Worksheet, r As Long, last As Long
    Set ws = Application.Caller.Worksheet.Parent.Worksheets("Evidence")
    If ws.Range("A1").Value2 <> "Row" Or ws.Range("G1").Value2 <> "Fingerprint" Then GoTo Missing
    last = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    For r = 2 To last
        If CStr(ws.Cells(r, 1).Value2) = RowID Then
            Item = Item - 1
            If Item = 0 Then
                OpenAuditSource = CStr(ws.Cells(r, 2).Value2) & " | " & CStr(ws.Cells(r, 7).Value2)
                Exit Function
            End If
        End If
    Next
Missing:
    OpenAuditSource = CVErr(xlErrNA)
End Function
