# Optional Windows PowerShell 5.1 desktop Excel acceptance exercise.
# Run only in a fresh synthetic test session, after reviewing the add-in.
# Does not install add-ins, change security settings or save any workbook.
#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
$excel = [Runtime.InteropServices.Marshal]::GetActiveObject('Excel.Application')
if ($excel.Workbooks.Count -ne 2) { throw 'Open only Original.xlsx and Refreshed.xlsx.' }
$old = $excel.Workbooks.Item('Original.xlsx')
$new = $excel.Workbooks.Item('Refreshed.xlsx')
if (!$old.Saved -or !$new.Saved) { throw 'Use saved, validated synthetic copies.' }
$eng = $old.Worksheets.Item('Linked balances').Range('A2').Value2
$schedule = $old.Worksheets.Item('Balance review').Range('F2').Value2
foreach ($id in @($eng, $schedule)) {
    if ($id -notmatch '\A[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\z') { throw 'Expected UUID' }
}
$bind = "'OpenAudit.xlam'!OAReviewBind"
if ($excel.Run($bind, $old) -ne $true) { throw 'Original rejected' }
$work = $excel.Workbooks.Add(-4167)
try {
    $sheet = $work.Worksheets.Item(1)
    $a = $sheet.Range('A1')
    $b = $sheet.Range('B1')
    $a.Formula = '=OpenAuditReviewBalance("{0}","{1}","1200")' -f $eng, $schedule
    $b.Formula = '=OpenAuditReviewBalance("{0}","{1}","1200",TRUE)' -f $eng, $schedule
    function Assert-Amounts([string]$Expected) {
        $sheet.Calculate()
        if ($a.Value2 -isnot [string] -or $a.Value2 -cne $Expected -or $b.Value2 -cne '100.00') {
            throw "Unexpected Excel result. Expected $Expected and 100.00"
        }
    }
    Assert-Amounts '90.00'
    if ($excel.Run($bind, $new) -ne $true) { throw 'Refreshed version rejected' }
    Assert-Amounts '85.00'
    if ($excel.Run($bind, $old) -ne $false) { throw 'Older version accepted' }
    $sheet.Calculate()
    if (!$excel.WorksheetFunction.IsNA($a) -or !$excel.WorksheetFunction.IsNA($b)) {
        throw 'Recalculation must pause both lookups after a rejected switch'
    }
    if ($excel.Run($bind, $new) -ne $true) { throw 'Could not recover latest binding' }
    Assert-Amounts '85.00'
    Write-Output "Refresh and stale rejection passed in Excel $($excel.Version) build $($excel.Build)"
} finally {
    $work.Close($false)
}
