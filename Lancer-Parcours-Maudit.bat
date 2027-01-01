@echo off
rem ============ A MODIFIER ============
rem Chemin du dossier du depot (celui qui contient backend et frontend)
set "REPO=%USERPROFILE%\Documents\GitHub\le-parcours-maudit"

rem ====================================

set "INIT_KEY=test123"
set "PORT=3000"
set "API_URL=http://localhost:3000"
set "FRONT_URL=http://localhost:5173"

where node >nul 2>nul || (echo Node.js n'est pas installe. Voir nodejs.org & pause & exit /b 1)
if not exist "%REPO%\backend\server.js" (echo Dossier introuvable : %REPO% & pause & exit /b 1)
cd /d "%REPO%"

rem Les cles sont dans .env (exclu de Git). Cree au premier lancement.
if not exist ".env" (
  echo # Laisser vide pour un essai sans base de donnees
  echo SUPABASE_URL=
  echo SUPABASE_SECRET_KEY=
  echo SUPABASE_PUBLISHABLE_KEY=
) > ".env"
for /f "usebackq eol=# tokens=1,* delims==" %%A in (".env") do set "%%A=%%B"

echo Installation des dependances...
pushd backend
call npm install || (echo Echec de npm install & pause & exit /b 1)
popd

rem Configuration locale du site (ignoree par Git)
setlocal
if not defined SUPABASE_URL set "SUPABASE_URL=http://localhost:54321"
if not defined SUPABASE_PUBLISHABLE_KEY set "SUPABASE_PUBLISHABLE_KEY=essai-local"
node netlify-build.mjs || (echo Echec de la configuration & pause & exit /b 1)
endlocal

start "API - fermer pour arreter" cmd /k node backend\server.js
start "SITE - fermer pour arreter" cmd /k node -e "const h=require('http'),f=require('fs'),p=require('path'),t={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css'};h.createServer((q,r)=>{const n=p.basename(q.url.split('?')[0])||'index.html';f.readFile(p.join('frontend',n),(e,d)=>{r.writeHead(e?404:200,{'Content-Type':t[p.extname(n)]||'text/plain'});r.end(d)})}).listen(5173,()=>console.log('Site : http://localhost:5173'))"

timeout /t 3 >nul
start "" http://localhost:5173
