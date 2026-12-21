@echo off
setlocal
pushd "%~dp0"
py -3.12 -c "import numpy" >nul 2>&1
if errorlevel 1 goto fallback
py -3.12 -B tools\public_setup.py %1
goto done
:fallback
python -c "import numpy" >nul 2>&1
if errorlevel 1 goto missing
python -B tools\public_setup.py %1
:done
if errorlevel 1 echo Review the message above before proceeding.
popd
pause
exit /b
:missing
echo A 64-bit Python with NumPy is required. Use the same one as the LUNAR science kit.
echo For Python 3.12, run py -3.12 -m pip install numpy
popd
pause
exit /b 1
