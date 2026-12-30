Attribute VB_Name = "OpenAudit"
Option Explicit

' Session-only reference to a user-selected, already open XLSX.
Private reviewBook As Workbook
Private reviewRows As Variant
Private reviewIndex As Collection
Private reviewSchedule As String
Private reviewPaused As Boolean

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

' Ribbon callbacks only. No automatic actions on workbook open or save.
Public Sub OAEvidence(ByVal control As Object)
    OpenAuditFindEvidence
End Sub

Public Sub OATransaction(ByVal control As Object)
    On Error GoTo Missing
    If TypeName(Selection) <> "Range" Then GoTo Missing
    If ActiveSheet.Name <> "Evidence" Or ActiveCell.Row < 2 Then GoTo Missing
    Dim ws As Worksheet, key As String, i As Long
    key = CStr(ActiveSheet.Cells(ActiveCell.Row, 1).Value2)
    If Len(key) <> 36 Then GoTo Missing
    Set ws = ActiveWorkbook.Worksheets("Testing")
    For i = 2 To ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
        If ws.Cells(i, 1).Value2 = key Then
            Application.Goto ws.Cells(i, 2), True
            Exit Sub
        End If
    Next
Missing:
    MsgBox "Select a linked row on Evidence.", vbInformation, "OpenAudit"
End Sub

Public Sub OADrafts(ByVal control As Object)
    On Error GoTo Missing
    Dim ws As Worksheet
    Set ws = ActiveWorkbook.Worksheets("Updates")
    If ws.Range("C1").Value2 <> "Revision" Then GoTo Missing
    Application.Goto ws.Range("E2"), True
    Exit Sub
Missing:
    MsgBox "Export a workbook with an unsubmitted draft.", vbInformation, "OpenAudit"
End Sub

Public Sub OACheck(ByVal control As Object)
    On Error GoTo Missing
    Dim ws As Worksheet, i As Long, last As Long, expected As String
    Set ws = ActiveWorkbook.Worksheets("Updates")
    If ws.Range("G1").Value2 <> "Check" Then GoTo Missing
    last = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    If last < 2 Then GoTo Missing
    For i = 2 To last
        expected = "=IF(COUNTA(E" & i & ":F" & i & ")=2,""Review"",""Incomplete"")"
        If ws.Range("G" & i).Formula <> expected Then GoTo Invalid
        If ws.Range("E" & i).HasFormula Or ws.Range("F" & i).HasFormula Then GoTo Invalid
        If Len(ws.Range("A" & i).Value2) <> 36 Or Len(ws.Range("B" & i).Value2) <> 36 Or Len(ws.Range("C" & i).Value2) <> 36 Then GoTo Invalid
    Next
    MsgBox "Updates formulas checked. Save the XLSX and review changes in OpenAudit before importing.", vbInformation, "OpenAudit"
    Exit Sub
Invalid:
    Application.Goto ws.Range("G" & i), True
    MsgBox "Check IDs, formulas and text on Updates row " & i, vbExclamation, "OpenAudit"
    Exit Sub
Missing:
    MsgBox "Cannot validate this Updates sheet. Re-export the workbook.", vbExclamation, "OpenAudit"
End Sub

' Read only from the caller workbook. Refresh the data in OpenAudit first.
Public Function OpenAuditBalance(ByVal Revision As String, ByVal Account As String, Optional ByVal Prior As Boolean = False) As Variant
    On Error GoTo Missing
    Application.Volatile
    Dim ws As Worksheet, r As Long, last As Long, col As Integer, found As Boolean
    Set ws = Application.Caller.Worksheet.Parent.Worksheets("Linked balances")
    If ws.Range("B1").Value2 <> "Lead revision" Or ws.Range("H1").Value2 <> "Adjusted" Then GoTo Missing
    If Len(Revision) <> 36 Or Len(Account) = 0 Then GoTo Missing
    col = IIf(Prior, 9, 8)
    last = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    For r = 2 To last
        If CStr(ws.Cells(r, 2).Value2) = Revision And CStr(ws.Cells(r, 4).Value2) = Account Then
            If found Or ws.Cells(r, col).HasFormula Or Not IsAuditAmount(CStr(ws.Cells(r, col).Value2)) Then GoTo Missing
            OpenAuditBalance = CStr(ws.Cells(r, col).Value2)
            found = True
        End If
    Next
    If found Then Exit Function
Missing:
    OpenAuditBalance = CVErr(xlErrNA)
End Function

' Recalculate against one explicitly named open macro-free export.
' Never open a workbook, write cells, or retrieve external data.
Public Function OpenAuditLiveBalance(ByVal SourceName As String, ByVal Engagement As String, ByVal Revisions As String, ByVal Account As String, Optional ByVal Prior As Boolean = False) As Variant
    On Error GoTo Invalid
    Application.Volatile
    Dim source As Workbook, ws As Worksheet, last As Long, r As Long
    Dim found As Boolean, col As Integer, amount As String
    If LCase$(Right$(SourceName, 5)) <> ".xlsx" Or Len(Engagement) <> 36 Then GoTo Invalid
    If Len(Revisions) < 74 Or Len(Account) = 0 Then GoTo Invalid
    Set source = Application.Workbooks(SourceName)
    If source.FileFormat <> xlOpenXMLWorkbook Then GoTo Invalid
    Set ws = source.Worksheets("Linked balances")
    If ws.Visible <> xlSheetVisible Then GoTo Invalid
    If ws.Range("A1").Value2 <> "Engagement" Or ws.Range("K1").Value2 <> "Sources" Then GoTo Invalid
    If ws.Range("D1").Value2 <> "Account" Or ws.Range("H1").Value2 <> "Adjusted" Or ws.Range("I1").Value2 <> "Comparative" Then GoTo Invalid
    col = IIf(Prior, 9, 8)
    last = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    For r = 2 To last
        If ws.Cells(r, 1).HasFormula Or ws.Cells(r, 4).HasFormula Or ws.Cells(r, 11).HasFormula Then GoTo Invalid
        If CStr(ws.Cells(r, 1).Value2) <> Engagement Then GoTo Invalid
        If CStr(ws.Cells(r, 11).Value2) = Revisions And CStr(ws.Cells(r, 4).Value2) = Account Then
            If found Or ws.Rows(r).Hidden Or ws.Cells(r, col).HasFormula Then GoTo Invalid
            amount = CStr(ws.Cells(r, col).Value2)
            If Not IsAuditAmount(amount) Then GoTo Invalid
            found = True
        End If
    Next
    If Not found Then GoTo Invalid
    OpenAuditLiveBalance = amount
    Exit Function
Invalid:
    OpenAuditLiveBalance = CVErr(xlErrNA)
End Function

' Preserve decimal text across localised versions of Excel without coercing
' money to a floating point number. Accept the exported signed cents format.
Private Function IsAuditAmount(ByVal text As String) As Boolean
    Dim n As Long, digit As String
    If Left$(text, 1) = "-" Then text = Mid$(text, 2)
    If Len(text) < 4 Or Len(text) > 48 Then Exit Function
    If Mid$(text, Len(text) - 2, 1) <> "." Then Exit Function
    For n = 1 To Len(text)
        If n <> Len(text) - 2 Then
            digit = Mid$(text, n, 1)
            If digit < "0" Or digit > "9" Then Exit Function
        End If
    Next
    IsAuditAmount = True
End Function

' A user must first validate the source in OpenAudit. No file is opened,
' edited, saved or downloaded here. A rejected switch pauses formula lookups.
Public Sub OARefresh(ByVal control As Object)
    If OAReviewBind(ActiveWorkbook) Then
        MsgBox "Review linked for this session. Recalculate your working sheet and check the amounts.", vbInformation, "OpenAudit"
    Else
        MsgBox "Review links paused. Use the current validated review or its direct refreshed copy. Check the engagement, schedule and previous sources.", vbExclamation, "OpenAudit"
    End If
End Sub

Private Function PlainRange(ByVal area As Range) As Boolean
    Dim state As Variant
    state = area.HasFormula
    If IsNull(state) Then Exit Function
    If state Then Exit Function
    state = area.MergeCells
    If IsNull(state) Then Exit Function
    If state Then Exit Function
    state = area.EntireRow.Hidden
    If IsNull(state) Then Exit Function
    If state Then Exit Function
    state = area.EntireColumn.Hidden
    If IsNull(state) Then Exit Function
    If state Then Exit Function
    PlainRange = True
End Function

Private Function SourceSet(ByVal value As String) As Boolean
    Dim parts As Variant, part As Variant
    parts = Split(value, ", ")
    If UBound(parts) < 1 Or UBound(parts) > 2 Then Exit Function
    For Each part In parts
        If Len(part) <> 36 Then Exit Function
        If Not part Like "????????-????-????-????-????????????" Then Exit Function
        If part Like "*[!0-9a-fA-F-]*" Then Exit Function
    Next part
    SourceSet = True
End Function

Public Function OAReviewBind(ByVal candidate As Workbook) As Boolean
    On Error GoTo Invalid
    Dim ws As Worksheet, reviewSheet As Worksheet, last As Long, r As Long, c As Integer
    Dim rowsIn As Variant, info As Variant, schedule As String, previous As String
    Dim headers As Variant, key As String, idx As New Collection, old As Long
    reviewPaused = True
    If Not candidate.Saved Then Exit Function
    If candidate.FileFormat <> xlOpenXMLWorkbook Or candidate.Sheets.Count <> 2 Then Exit Function
    If LCase$(Right$(candidate.Name, 5)) <> ".xlsx" Then Exit Function
    Set ws = candidate.Worksheets("Linked balances")
    Set reviewSheet = candidate.Worksheets("Balance review")
    If ws.Visible <> xlSheetVisible Or reviewSheet.Visible <> xlSheetVisible Then Exit Function
    last = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    If last < 2 Or last > 10001 Then Exit Function
    If reviewSheet.Cells(reviewSheet.Rows.Count, 6).End(xlUp).Row <> last Then Exit Function
    If Not PlainRange(ws.Range("A1:L" & last)) Then Exit Function
    If Not PlainRange(reviewSheet.Range("F1:G" & last)) Then Exit Function
    headers = Split("Engagement|Lead revision|SHA-256|Account|Caption|Unadjusted|Journal|Adjusted|Comparative|Entries|Sources|Reviewed by", "|")
    For c = 1 To 12
        If ws.Cells(1, c).Value2 <> headers(c - 1) Then Exit Function
    Next c
    If reviewSheet.Range("F1").Value2 <> "Schedule" Or reviewSheet.Range("G1").Value2 <> "Previous sources" Then Exit Function
    rowsIn = ws.Range("A2:L" & last).Value2
    info = reviewSheet.Range("F2:G" & last).Value2
    schedule = CStr(info(1, 1))
    previous = CStr(info(1, 2))
    If Len(schedule) <> 36 Or Len(rowsIn(1, 1)) <> 36 Then Exit Function
    If Not SourceSet(CStr(rowsIn(1, 11))) Then Exit Function
    If previous <> "Original" And Not SourceSet(previous) Then Exit Function
    If previous = rowsIn(1, 11) Then Exit Function
    If Not reviewIndex Is Nothing Then
        If schedule <> reviewSchedule Or rowsIn(1, 1) <> reviewRows(1, 1) Then Exit Function
        If UBound(rowsIn, 1) <> UBound(reviewRows, 1) Then Exit Function
        If rowsIn(1, 11) <> reviewRows(1, 11) And previous <> reviewRows(1, 11) Then Exit Function
    End If
    For r = 1 To last - 1
        If info(r, 1) <> schedule Or info(r, 2) <> previous Then Exit Function
        If rowsIn(r, 1) <> rowsIn(1, 1) Or rowsIn(r, 11) <> rowsIn(1, 11) Then Exit Function
        If rowsIn(r, 2) <> Mid$(rowsIn(r, 11), 39, 36) Then Exit Function
        If Len(rowsIn(r, 3)) <> 64 Or rowsIn(r, 3) <> rowsIn(1, 3) Then Exit Function
        For c = 6 To 9
            If VarType(rowsIn(r, c)) <> vbString Then Exit Function
            If Not IsAuditAmount(CStr(rowsIn(r, c))) Then Exit Function
        Next c
        If VarType(rowsIn(r, 4)) <> vbString Or Len(rowsIn(r, 4)) = 0 Then Exit Function
        key = "A" & rowsIn(r, 4)
        idx.Add r, key
        If Not reviewIndex Is Nothing Then
            old = reviewIndex.Item(key)
            If rowsIn(r, 4) <> reviewRows(old, 4) Then Exit Function
            If rowsIn(1, 11) = reviewRows(1, 11) Then
                For c = 1 To 12
                    If rowsIn(r, c) <> reviewRows(old, c) Then Exit Function
                Next c
            End If
        End If
    Next r
    reviewRows = rowsIn
    reviewSchedule = schedule
    Set reviewIndex = idx
    Set reviewBook = candidate
    reviewPaused = False
    OAReviewBind = True
    Exit Function
Invalid:
    OAReviewBind = False
End Function

Public Function OpenAuditReviewBalance(ByVal Engagement As String, ByVal Schedule As String, ByVal Account As String, Optional ByVal Prior As Boolean = False) As Variant
    On Error GoTo Missing
    Application.Volatile
    Dim ws As Worksheet, r As Long, c As Long, live As Variant
    If reviewPaused Or reviewIndex Is Nothing Then GoTo Missing
    If Engagement <> reviewRows(1, 1) Or Schedule <> reviewSchedule Then GoTo Missing
    If Not (Application.Workbooks(reviewBook.Name) Is reviewBook) Then GoTo Missing
    If Not reviewBook.Saved Then GoTo Missing
    Set ws = reviewBook.Worksheets("Linked balances")
    If ws.Visible <> xlSheetVisible Then GoTo Missing
    r = reviewIndex.Item("A" & Account)
    If Account <> reviewRows(r, 4) Then GoTo Missing
    If Not PlainRange(ws.Cells(r + 1, 1).Resize(1, 12)) Then GoTo Missing
    live = ws.Cells(r + 1, 1).Resize(1, 12).Value2
    For c = 1 To 12
        If live(1, c) <> reviewRows(r, c) Then GoTo Missing
    Next c
    OpenAuditReviewBalance = reviewRows(r, IIf(Prior, 9, 8))
    Exit Function
Missing:
    OpenAuditReviewBalance = CVErr(xlErrNA)
End Function
