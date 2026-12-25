# Gets Dekko and opens its settings page: https://github.com/Aryan-Techie/phonebox-dekko
#
#   irm https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.ps1 | iex
#
# It puts Dekko's newest release and a Python of its own in %LOCALAPPDATA%\Dekko, a command `dekko` on your PATH and Dekko in your Start menu.
# Nothing goes on the phone and nothing is started before you press Apply on the settings page. It never asks for an
# administrator. Later `dekko update` says what is new, and gets it after your yes. Settings > Apps > Installed apps takes Dekko
# away again.

# all of it is one block, so that half a download does nothing
& {
    # started from PowerShell 7, Windows' own one is sent to the modules of the other, which it cannot load
    if ($PSVersionTable.PSEdition -ne 'Core') { $env:PSModulePath = "$PSHOME\Modules;$env:PSModulePath" }
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'      # Windows PowerShell takes many times longer when it draws a bar
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072      # TLS 1.2, which old Windows 10 leaves out

    # from python.org, whose release page lists the same sums
    $version = '3.14.11'
    $sums = @{ amd64 = '52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964'; arm64 = 'e3468b4af2bec7dd6390a271f347213b1a18658b0bf33a9d2b73554a2fba536e' }

    $from = $env:DEKKO_FROM      # a folder: of `dekko update`, which has proven it, or of somebody who works on Dekko
    $releases = if ($env:DEKKO_RELEASES) { $env:DEKKO_RELEASES } else { 'https://github.com/Aryan-Techie/phonebox-dekko/releases' }
    $place = Join-Path $env:LOCALAPPDATA 'Dekko'
    $app = Join-Path $place 'app'
    $python = Join-Path $place "python-$version"
    $work = Join-Path $place "new-$PID"

    function Get-File($address, $file) {
        Invoke-WebRequest -UseBasicParsing -Uri $address -OutFile $file
    }
    function Expand-File($zip, $folder) {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($zip, $folder)
    }
    # a virus scanner that looks at new files keeps their folder from being moved for a moment
    function Move-Folder($old, $new) {
        for ($try = 1; ; $try++) {
            try { [IO.Directory]::Move($old, $new); return } catch { if ($try -ge 40) { throw }; Start-Sleep -Milliseconds 100 }
        }
    }
    # there may be half of one: Windows keeps a program that still ran when its folder was deleted
    function Test-Python {
        if (-not (Test-Path "$python\python.exe")) { return $false }
        $try = New-Object Diagnostics.ProcessStartInfo "$python\python.exe", '-c "import ctypes, ssl"'
        $try.UseShellExecute = $false; $try.CreateNoWindow = $true; $try.RedirectStandardError = $true
        $run = [Diagnostics.Process]::Start($try)
        $run.StandardError.ReadToEnd() | Out-Null
        $run.WaitForExit()
        $run.ExitCode -eq 0
    }

    try {
        if ([Environment]::OSVersion.Version.Build -lt 17763) { throw 'Dekko needs Windows 11, or Windows 10 from version 1809 on.' }
        $kind = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
        if (-not $sums[$kind]) { throw "Dekko needs a 64-bit Windows. This one is $kind." }
        if ((Test-Path $app) -and -not (Test-Path "$app\dekko")) { throw "$app is there already and is not Dekko." }

        Write-Host $(if (Test-Path $app) { "Updating Dekko in $place" } else { "Getting Dekko into $place" })
        New-Item -ItemType Directory -Force $work | Out-Null
        if ($from) {
            $new = "$work\dekko"
            New-Item -ItemType Directory $new | Out-Null
            foreach ($one in 'CHANGELOG.md', 'config.example.json', 'dekko', 'install.ps1', 'LICENSE', 'README.md', 'dashboard', 'demo', 'helper', 'pages', 'src') { Copy-Item -Recurse "$from\$one" $new }
        } else {
            Get-File "$releases/latest/download/release.json" "$work\release.json"
            $release = Get-Content -Raw -Encoding UTF8 "$work\release.json" | ConvertFrom-Json
            if ($release.version -notmatch '^\d+\.\d+\.\d+$') { throw 'GitHub does not say which release is the newest. Try again in a while.' }
            Get-File "$releases/download/v$($release.version)/dekko-$($release.version).zip" "$work\dekko.zip"
            if ((Get-FileHash "$work\dekko.zip" -Algorithm SHA256).Hash -ne $release.archive.sha256) { throw 'Dekko did not arrive as it was published. Run this again.' }
            Expand-File "$work\dekko.zip" "$work\dekko"
            $new = (Get-ChildItem "$work\dekko" -Directory | Select-Object -First 1).FullName
        }
        if (-not (Test-Path "$new\src\dekko\windows.py")) { throw 'What was downloaded is not Dekko.' }

        if (-not (Test-Python)) {
            Get-File "https://www.python.org/ftp/python/$version/python-$version-embed-$($kind.ToLower()).zip" "$work\python.zip"
            if ((Get-FileHash "$work\python.zip" -Algorithm SHA256).Hash -ne $sums[$kind]) { throw 'Python did not arrive as python.org published it. Run this again.' }
            Expand-File "$work\python.zip" "$work\python"
            if (Test-Path $python) {
                try { Remove-Item -Recurse -Force $python } catch { throw 'Dekko still runs in another window. Close that, and run this again.' }
            }
            Move-Folder "$work\python" $python
        }

        # the old one goes only when the new one is whole, and comes back if it cannot take its place or does not start
        $before = if (Test-Path "$place\bin\dekko.cmd") { [regex]::Match((Get-Content -Raw "$place\bin\dekko.cmd"), 'python-[\d.]+').Value }
        if (Test-Path $app) { Move-Folder $app "$work\old" }
        try { Move-Folder $new $app } catch { if (Test-Path "$work\old") { Move-Folder "$work\old" $app }; throw }

        & "$python\python.exe" "$app\dekko" settle
        if ($LASTEXITCODE) {
            $back = ''
            if (Test-Path "$work\old") {
                Move-Folder $app "$work\broken"
                Move-Folder "$work\old" $app
                if ($before) { & "$place\$before\python.exe" "$app\dekko" settle }
                $back = 'The version from before is back. '
            }
            throw "This version of Dekko does not start on this computer. $($back)Please report it: https://github.com/Aryan-Techie/phonebox-dekko/issues"
        }
    } catch {
        $why = $_.Exception
        while ($why.InnerException) { $why = $why.InnerException }
        Write-Host $why.Message -ForegroundColor Red
        if ($env:DEKKO_UPDATE) { exit 1 }
        return
    } finally {
        if (Test-Path $work) { Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue }
    }
    if ($env:DEKKO_UPDATE) { return }

    $env:Path = "$env:Path;$place\bin"      # for this terminal: only new ones read it from Windows
    try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 http://127.0.0.1:8765/api/state | Out-Null; $phonebox = $true } catch { $phonebox = $false }
    if ($phonebox) {
        Write-Host 'Opening Dekko''s settings. Later: Dekko in the Start menu, or dekko settings, dekko update, dekko rollback, dekko uninstall'
        if (-not $env:DEKKO_NO_OPEN) { Start-Process "$python\pythonw.exe" "`"$app\dekko`" settings" }
    } else {
        Write-Host ''
        Write-Host 'Dekko is here. It needs PhoneBox, which does not answer on this computer yet:'
        Write-Host '  1. Install PhoneBox and connect your phone: https://github.com/ersinkoc/phonebox'
        Write-Host '  2. Open Dekko from the Start menu, or run: dekko settings'
        Write-Host ''
        Write-Host 'To look around first, without a phone: dekko demo'
    }
}
