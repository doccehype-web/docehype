@echo off
chcp 65001 >nul
cd /d "%~dp0loja"
if not exist node_modules (
  echo Instalando dependencias pela primeira vez...
  call npm install || goto :erro
)
call npm run setup || goto :erro
echo.
echo  Loja:   http://localhost:3000
echo  Painel: http://localhost:3000/admin  (acesso em CREDENCIAIS-DEMO.md)
echo  Para desligar: Ctrl+C
echo.
call npm run dev
goto :eof
:erro
echo Algo deu errado. Veja a mensagem acima.
pause
