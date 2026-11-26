$PYTHON = "C:\Users\RG\AppData\Local\Python\bin\python3.exe"
$SCRIPT = "C:\Users\RG\.openclaw\workspace\projects\garden-planner\tools\sticker-generate-one.py"
$LOG    = "C:\Users\RG\.openclaw\workspace\projects\garden-planner\tools\regen-10.log"
$RESULTS = "C:\Users\RG\.openclaw\workspace\projects\garden-planner\tools\regen-10-results.txt"

$plants = @(
    "hydrangea soft pink regen",
    "snapdragon cluster regen",
    "loganberry regen",
    "ajuga regen",
    "creeping jenny regen",
    "pachysandra regen",
    "vinca regen",
    "horseradish regen",
    "hyssop regen",
    "comfrey red regen"
)

"" | Out-File $RESULTS -Encoding utf8
"Regen started: $(Get-Date)" | Tee-Object -FilePath $LOG

$summary = @()

foreach ($plant in $plants) {
    "=== START: $plant ===" | Tee-Object -FilePath $LOG -Append
    $start = Get-Date
    & $PYTHON $SCRIPT $plant --force 2>&1 | Tee-Object -FilePath $LOG -Append
    $exit = $LASTEXITCODE
    $elapsed = [int]((Get-Date) - $start).TotalSeconds
    if ($exit -eq 0) {
        $status = "OK ($elapsed s)"
    } else {
        $status = "FAIL (exit $exit, $elapsed s)"
    }
    "=== END: $plant — $status ===" | Tee-Object -FilePath $LOG -Append
    $summary += "$plant → $status"
    Start-Sleep -Seconds 3
}

"" | Tee-Object -FilePath $LOG -Append
"=== SUMMARY ===" | Tee-Object -FilePath $LOG -Append
$summary | Tee-Object -FilePath $LOG -Append

# Write results for the agent to pick up
$summary | Out-File $RESULTS -Encoding utf8
"DONE" | Add-Content $RESULTS
