@echo off
setlocal enabledelayedexpansion

rem native-client bootstrap installer (Windows)
rem 1. uses the system Node.js when it is 7.6+ (the TUI needs 18+, otherwise
rem    the line-based plain mode is used automatically)
rem 2. otherwise downloads a portable Node.js runtime -- curl, PowerShell,
rem    BITS or an existing Node.js, with retries and SHA-256 verification
rem 3. app\install.js performs the installation, including the HKCU registry
rem    entries; there are no REG ADD commands left in this file

rem UTF-8 output for the installer glyphs (modern consoles only)
chcp 65001 >nul 2>&1

rem keep system tools first so a stray curl.exe in the PATH cannot hijack us
SET PATH=C:\Windows\System32;%PATH%

pushd "%~dp0" || (
  echo Failed to change to the script directory
  pause
  exit /b 1
)
set "SCRIPT_DIR=%CD%"
set "APP_DIR=%SCRIPT_DIR%\app"

if not exist "%APP_DIR%\install.js" (
  echo [ERROR] To run the installer, please first unzip the archive
  pause
  exit /b 1
)

set "NODE_VERSION=v26.15.0"
set "NODE_BASE_URL=https://nodejs.org/download/release/%NODE_VERSION%"
if defined NODE_MIRROR set "NODE_BASE_URL=%NODE_MIRROR%/%NODE_VERSION%"
set "EC=0"

rem --- 1) system Node.js 7.6+? ------------------------------------------------

set "HAVE_NODE="
where node >nul 2>&1 && set "HAVE_NODE=1"
if defined HAVE_NODE (
  node -e "process.exit((function(){var v=process.versions.node.split('.');return +v[0]*10000+(+v[1])*100+(+(v[2]||0));})()>=70600?0:1)" >nul 2>&1
  if not errorlevel 1 (
    echo .. Using system Node.js
    node "%APP_DIR%\install.js" %*
    set "EC=!errorlevel!"
    goto :finish
  )
  echo .. System Node.js is older than 7.6; downloading a portable runtime...
) else (
  echo .. System Node.js not found; downloading a portable runtime...
)

rem --- 2) download a portable runtime -----------------------------------------

set "ARCHIVE_NAME=node-%NODE_VERSION%-win-x64.zip"
set "ARCHIVE_DIR=node-%NODE_VERSION%-win-x64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" (
  set "ARCHIVE_NAME=node-%NODE_VERSION%-win-arm64.zip"
  set "ARCHIVE_DIR=node-%NODE_VERSION%-win-arm64"
) else if /i "%PROCESSOR_ARCHITECTURE%"=="x86" (
  set "ARCHIVE_NAME=node-%NODE_VERSION%-win-x86.zip"
  set "ARCHIVE_DIR=node-%NODE_VERSION%-win-x86"
)

set "WORK_DIR=%TEMP%\node-installer-%RANDOM%"
set "TEMP_DIR=%WORK_DIR%\temp"
set "DEST_DIR=%WORK_DIR%\node"
set "ARCHIVE=%TEMP_DIR%\%ARCHIVE_NAME%"
set "SHASUMS=%TEMP_DIR%\SHASUMS256.txt"
set "URL=%NODE_BASE_URL%/%ARCHIVE_NAME%"
set "SHA_URL=%NODE_BASE_URL%/SHASUMS256.txt"

mkdir "%WORK_DIR%" >nul 2>&1
mkdir "%TEMP_DIR%" >nul 2>&1

set /a ROUND=1
:download
echo .. Downloading %URL%
call :fetch "%URL%" "%ARCHIVE%"
if errorlevel 1 (
  set /a ROUND+=1
  if !ROUND! gtr 3 goto :download_failed
  echo .. Download failed; retrying in 3 seconds...
  ping -n 4 127.0.0.1 >nul
  goto :download
)

rem --- 3) verify SHA-256 --------------------------------------------------------

call :fetch "%SHA_URL%" "%SHASUMS%"
set "EXPECTED="
if exist "%SHASUMS%" (
  for /f "tokens=1" %%h in ('findstr /i /c:"%ARCHIVE_NAME%" "%SHASUMS%" 2^>nul') do if not defined EXPECTED set "EXPECTED=%%h"
)
if not defined EXPECTED (
  echo .. Could not get the checksum list; skipping verification
) else (
  set "ACTUAL="
  for /f "skip=1 tokens=1" %%h in ('certutil -hashfile "%ARCHIVE%" SHA256 2^>nul') do if not defined ACTUAL set "ACTUAL=%%h"
  if not defined ACTUAL (
    echo .. Could not compute SHA-256; skipping verification
  ) else if /i not "!ACTUAL!"=="%EXPECTED%" (
    echo .. CHECKSUM MISMATCH for %ARCHIVE_NAME%
    echo    expected: %EXPECTED%
    echo    actual:   !ACTUAL!
    del /f /q "%ARCHIVE%" >nul 2>&1
    set /a ROUND+=1
    if !ROUND! gtr 3 goto :download_failed
    goto :download
  ) else (
    echo .. Checksum OK
  )
)

rem --- 4) extract and run --------------------------------------------------------

echo .. Extracting %ARCHIVE_NAME%
mkdir "%DEST_DIR%" >nul 2>&1
tar -xf "%ARCHIVE%" -C "%DEST_DIR%" >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Expand-Archive -Path '%ARCHIVE%' -DestinationPath '%DEST_DIR%' -Force" >nul 2>&1
  if errorlevel 1 (
    echo .. Extraction failed; the archive is probably corrupt
    goto :cleanup_fail
  )
)
if not exist "%DEST_DIR%\%ARCHIVE_DIR%\node.exe" (
  echo .. The downloaded runtime is incomplete
  goto :cleanup_fail
)

echo .. Running the installer with the portable runtime
"%DEST_DIR%\%ARCHIVE_DIR%\node.exe" "%APP_DIR%\install.js" --add_node %*
set "EC=!errorlevel!"
goto :cleanup

rem --- helpers -------------------------------------------------------------------

:fetch
rem download chain: curl, PowerShell, BITS, an existing Node.js
where curl >nul 2>&1
if not errorlevel 1 (
  curl -fL --connect-timeout 15 --retry 3 --retry-delay 2 -o "%~2" "%~1" >nul 2>&1
  if not errorlevel 1 exit /b 0
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue';[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;Invoke-WebRequest -Uri '%~1' -OutFile '%~2' -TimeoutSec 120" >nul 2>&1
if not errorlevel 1 exit /b 0
bitsadmin /transfer ncc /download /priority foreground "%~1" "%~2" >nul 2>&1
if not errorlevel 1 exit /b 0
if defined HAVE_NODE (
  node "%APP_DIR%\installer\download.js" "%~1" "%~2" >nul 2>&1
  if not errorlevel 1 exit /b 0
)
exit /b 1

:download_failed
echo.
echo .. Could not download Node.js %NODE_VERSION% after several attempts.
echo    Tried curl, PowerShell, BITS and Node.js.
echo.
echo    Check your network or proxy settings, or install Node.js manually
echo    from https://nodejs.org/ and re-run this installer.
set "EC=3"
goto :cleanup

:cleanup_fail
set "EC=3"
goto :cleanup

:cleanup
rmdir /s /q "%WORK_DIR%" >nul 2>&1

:finish
echo.
if "%EC%"=="0" (
  echo .. Native client is ready.
) else (
  echo .. Installation failed with exit code %EC%.
)
popd
pause
exit /b %EC%
