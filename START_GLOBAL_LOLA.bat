@echo off
setlocal
cd /d "%~dp0"
echo LUNAR - Select the Science folder containing data\lola\256ppd.
echo Keep this window open while viewing global data. Press Ctrl+C to stop.
py -3.12 -c "import numpy" >nul 2>&1
if not errorlevel 1 (
  py -3.12 -B tools\launch_global.py %*
  goto finish
)
py -3 -c "import numpy" >nul 2>&1
if not errorlevel 1 (
  py -3 -B tools\launch_global.py %*
  goto finish
)
python -c "import numpy" >nul 2>&1
if not errorlevel 1 (
  python -B tools\launch_global.py %*
  goto finish
)
echo Use 64-bit Python 3.10 or newer with NumPy. For Python 3.12 run
echo py -3.12 -m pip install numpy
pause
exit /b 1
:finish
if errorlevel 1 (
  pause
  exit /b 1
)
exit /b 0
