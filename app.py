import os, sqlite3, secrets, random, threading, time, json
from functools import wraps
from urllib.parse import urlencode
import requests
from flask import Flask, session, redirect, request, render_template, jsonify, abort, url_for
from dotenv import load_dotenv
load_dotenv()
app=Flask(__name__)
app.secret_key=os.getenv('FLASK_SECRET_KEY',secrets.token_hex(32))
app.config.update(SESSION_COOKIE_HTTPONLY=True,SESSION_COOKIE_SAMESITE='Lax',SESSION_COOKIE_SECURE=os.getenv('PUBLIC_BASE_URL','').startswith('https://'))
DB=os.getenv('DB_PATH','game.db')
BROADCASTER=os.getenv('BROADCASTER_LOGIN','laprune88').lower()
MODS={x.strip().lower() for x in os.getenv('MODERATOR_LOGINS','').split(',') if x.strip()}
EVENTS=[
 ('hunt','🏃','Une chasse commence'),
 ('event','👻','Événement paranormal'),
 ('door','🚪','Porte manipulée par le fantôme'),
 ('light','💡','Lumière éteinte par le fantôme'),
 ('salt','🧂','Le fantôme marche dans le sel'),
 ('crucifix','✝️','Un crucifix bloque une chasse'),
 ('objective','🎯','Objectif secondaire validé'),
 ('item','🪑','Objet déplacé par le fantôme'),
 ('sound','🔊','Son paranormal entendu'),
 ('photo','📸','3 photos uniques sont prises'),
 ('death','💀','Un joueur meurt'),
 ('spirit_box','📻','Une réponse à la Spirit Box est obtenue'),
 ('writing','📖','Une écriture apparaît dans le livre'),
 ('freezing','🌡️','Des températures glaciales sont constatées'),
 ('dots','🟢','Une silhouette apparaît dans le D.O.T.S.'),
 ('uv','🔦','Une empreinte UV est observée'),
 ('emf5','📟','Un EMF niveau 5 est relevé'),
 ('orb','🔮','Un orbe fantomatique est observé'),
 ('flame','🕯️','Le fantôme éteint une flamme'),
 ('breaker','⚡','Le fantôme coupe le disjoncteur'),
 ('singing','🎵','Le fantôme chante/pleure pendant un événement paranormal'),
 ('manifestation','🫥','Le fantôme se manifeste visuellement'),
 ('ghost_correct','🏆','L’entité est correctement identifiée en fin de contrat'),
 ('all_objectives','✅','Tous les objectifs secondaires sont terminés'),
 ('bone_found','🦴','Un os est découvert dans le lieu hanté'),
 ('cursed_used','🃏','Un objet maudit est utilisé'),
 ('ghost_photo','📸','Une photo du fantôme est prise'),
 ('incense_hunt','🌫️','Un encens est utilisé pendant une chasse'),
 ('hunt_survived','🛡️','Un joueur survit à une chasse'),
 ('team_wipe','☠️','Tous les joueurs de l’enquête sont éliminés'),
]
EVENT_MAP={e[0]:e for e in EVENTS}
LOCK=threading.RLock()
CLAIM_SECONDS=120
def conn():
 c=sqlite3.connect(DB,timeout=15);c.row_factory=sqlite3.Row;return c
def init():
 with conn() as c:
  c.executescript('''CREATE TABLE IF NOT EXISTS games(id INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'registration', contract INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS players(game_id INTEGER NOT NULL, user_id TEXT NOT NULL, login TEXT NOT NULL, display TEXT NOT NULL, path TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(game_id,user_id));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, game_id INTEGER NOT NULL, kind TEXT NOT NULL, snapshot TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);''')
  columns={r['name'] for r in c.execute('PRAGMA table_info(events)')}
  if 'expires_at' not in columns:c.execute('ALTER TABLE events ADD COLUMN expires_at REAL')
  if 'eligible' not in columns:c.execute("ALTER TABLE events ADD COLUMN eligible TEXT NOT NULL DEFAULT '[]'")
  c.execute('CREATE TABLE IF NOT EXISTS claims(event_id INTEGER NOT NULL, game_id INTEGER NOT NULL, user_id TEXT NOT NULL, claimed_at REAL NOT NULL, PRIMARY KEY(event_id,user_id))')
  if not c.execute('SELECT 1 FROM games').fetchone():c.execute("INSERT INTO games(status) VALUES('registration')")
init()
def game(c):return c.execute('SELECT * FROM games ORDER BY id DESC LIMIT 1').fetchone()
def is_mod():return session.get('login','').lower() in MODS|{BROADCASTER}
def auth(fn):
 @wraps(fn)
 def wrapped(*a,**kw):
  if not session.get('uid'):return jsonify(error='Connexion Twitch nécessaire'),401
  return fn(*a,**kw)
 return wrapped
def mod(fn):
 @wraps(fn)
 @auth
 def wrapped(*a,**kw):
  if not is_mod():return jsonify(error='Accès réservé aux modérateurs'),403
  return fn(*a,**kw)
 return wrapped
def claimable(c,g,p):
 if not p or g['status']!='running' or p['step']>=8:return None
 now=time.time();current=json.loads(p['path'])[p['step']]
 rows=c.execute('SELECT id,eligible,expires_at FROM events WHERE game_id=? AND kind=? AND expires_at>? ORDER BY id DESC',(g['id'],current,now)).fetchall()
 for row in rows:
  if p['user_id'] in json.loads(row['eligible']) and not c.execute('SELECT 1 FROM claims WHERE event_id=? AND user_id=?',(row['id'],p['user_id'])).fetchone():
   return {'event_id':row['id'],'expires_at':row['expires_at'],'seconds_left':max(0,int(row['expires_at']-now))}
 return None

def public_player(p):
 path=json.loads(p['path']);step=p['step'];eid=path[step] if step<len(path) else None
 return dict(login=p['login'],display=p['display'],step=step,total=len(path),mission=dict(id=eid,icon=EVENT_MAP[eid][1],label=EVENT_MAP[eid][2]) if eid else None)
def join_player(uid,login,display):
 with LOCK,conn() as c:
  g=game(c)
  if g['status']!='registration':return False,'Les inscriptions sont fermées.'
  if c.execute('SELECT 1 FROM players WHERE game_id=? AND user_id=?',(g['id'],uid)).fetchone():return True,'Tu es déjà inscrit(e) !'
  path=random.SystemRandom().sample([e[0] for e in EVENTS],8)
  c.execute('INSERT INTO players(game_id,user_id,login,display,path) VALUES(?,?,?,?,?)',(g['id'],uid,login.lower(),display,json.dumps(path)))
  return True,'Bienvenue dans Le Parcours Maudit !'
@app.get('/')
def home():
 with conn() as c:
  g=game(c);p=c.execute('SELECT * FROM players WHERE game_id=? AND user_id=?',(g['id'],session.get('uid',''))).fetchone() if session.get('uid') else None
  count=c.execute('SELECT count(*) FROM players WHERE game_id=?',(g['id'],)).fetchone()[0]
 return render_template('index.html',user=session.get('display'),moderator=is_mod(),g=dict(g),player=public_player(p) if p else None,count=count)
@app.get('/login')
def login():
 if not os.getenv('TWITCH_CLIENT_ID') or not os.getenv('TWITCH_CLIENT_SECRET'):return 'Configurez les identifiants Twitch dans .env',503
 state=secrets.token_urlsafe(32);session['oauth_state']=state
 params=dict(client_id=os.environ['TWITCH_CLIENT_ID'],redirect_uri=os.getenv('TWITCH_REDIRECT_URI','http://localhost:5000/callback'),response_type='code',scope='',state=state)
 return redirect('https://id.twitch.tv/oauth2/authorize?'+urlencode(params))
@app.get('/callback')
def callback():
 state=session.pop('oauth_state',None)
 if not state or not secrets.compare_digest(state,request.args.get('state','')):abort(400)
 if not request.args.get('code'):abort(400)
 r=requests.post('https://id.twitch.tv/oauth2/token',data=dict(client_id=os.environ['TWITCH_CLIENT_ID'],client_secret=os.environ['TWITCH_CLIENT_SECRET'],code=request.args['code'],grant_type='authorization_code',redirect_uri=os.getenv('TWITCH_REDIRECT_URI','http://localhost:5000/callback')),timeout=12)
 r.raise_for_status();token=r.json()['access_token']
 u=requests.get('https://api.twitch.tv/helix/users',headers={'Authorization':'Bearer '+token,'Client-Id':os.environ['TWITCH_CLIENT_ID']},timeout=12);u.raise_for_status();profile=u.json()['data'][0]
 session.clear();session.update(uid=profile['id'],login=profile['login'].lower(),display=profile['display_name']);return redirect('/')
@app.get('/logout')
def logout():session.clear();return redirect('/')
@app.post('/api/join')
@auth
def join():
 ok,msg=join_player(session['uid'],session['login'],session['display']);return jsonify(ok=ok,message=msg),200 if ok else 409
@app.get('/api/me')
@auth
def me():
 with conn() as c:
  g=game(c);p=c.execute('SELECT * FROM players WHERE game_id=? AND user_id=?',(g['id'],session['uid'])).fetchone()
 return jsonify(game=dict(g),player=public_player(p) if p else None,claim=claimable(c,g,p))
@app.post('/api/claim')
@auth
def claim():
 with LOCK,conn() as c:
  g=game(c)
  p=c.execute('SELECT * FROM players WHERE game_id=? AND user_id=?',(g['id'],session['uid'])).fetchone()
  if not p:return jsonify(error='Tu ne participes pas à cette partie.'),409
  available=claimable(c,g,p)
  if not available:return jsonify(error='Mission non validée par le modo, délai dépassé ou partie en pause.'),409
  c.execute('INSERT INTO claims(event_id,game_id,user_id,claimed_at) VALUES(?,?,?,?)',(available['event_id'],g['id'],session['uid'],time.time()))
  c.execute('UPDATE players SET step=step+1 WHERE game_id=? AND user_id=?',(g['id'],session['uid']))
  step=p['step']+1
  if step==8:c.execute("UPDATE games SET status='finished' WHERE id=?",(g['id'],))
 return jsonify(ok=True,step=step,finished=step==8)

@app.get('/mod')
def modpage():
 if not session.get('uid'):return redirect('/login')
 if not is_mod():abort(403)
 return render_template('mod.html',events=EVENTS)
@app.get('/api/mod/state')
@mod
def modstate():
 with conn() as c:
  g=game(c);ps=c.execute('SELECT * FROM players WHERE game_id=? ORDER BY step DESC,display ASC',(g['id'],)).fetchall()
  players=[]
  for p in ps:
   d=public_player(p);d['path']=[dict(id=e,icon=EVENT_MAP[e][1],label=EVENT_MAP[e][2]) for e in json.loads(p['path'])];players.append(d)
  last=c.execute('SELECT id,kind,created_at,expires_at FROM events WHERE game_id=? ORDER BY id DESC LIMIT 1',(g['id'],)).fetchone()
 return jsonify(game=dict(g),players=players,last=dict(last) if last else None)
@app.post('/api/mod/action')
@mod
def action():
 body=request.get_json(silent=True) or {};kind=body.get('action');event=body.get('event')
 with LOCK,conn() as c:
  g=game(c);gid=g['id']
  if kind=='start' and g['status']=='registration':c.execute("UPDATE games SET status='running' WHERE id=?",(gid,))
  elif kind=='pause' and g['status']=='running':c.execute("UPDATE games SET status='paused' WHERE id=?",(gid,))
  elif kind=='resume' and g['status']=='paused':c.execute("UPDATE games SET status='running' WHERE id=?",(gid,))
  elif kind=='next' and g['status'] in ('running','paused'):c.execute('UPDATE games SET contract=contract+1 WHERE id=?',(gid,))
  elif kind=='event' and g['status']=='running' and event in EVENT_MAP:
   ps=c.execute('SELECT * FROM players WHERE game_id=?',(gid,)).fetchall()
   # Eligibility is frozen when the moderator validates the event.
   eligible=[p['user_id'] for p in ps if p['step']<8 and json.loads(p['path'])[p['step']]==event]
   expires=time.time()+CLAIM_SECONDS
   c.execute('INSERT INTO events(game_id,kind,snapshot,eligible,expires_at) VALUES(?,?,?,?,?)',(gid,event,'{}',json.dumps(eligible),expires))
  elif kind=='undo':
   last=c.execute('SELECT * FROM events WHERE game_id=? ORDER BY id DESC LIMIT 1',(gid,)).fetchone()
   if not last:return jsonify(error='Aucune validation à annuler'),409
   # Undo only claims made against this exact validation.
   claims=c.execute('SELECT user_id FROM claims WHERE event_id=?',(last['id'],)).fetchall()
   for claim_row in claims:
    c.execute('UPDATE players SET step=MAX(0,step-1) WHERE game_id=? AND user_id=?',(gid,claim_row['user_id']))
   c.execute('DELETE FROM claims WHERE event_id=?',(last['id'],))
   c.execute('DELETE FROM events WHERE id=?',(last['id'],))
   if g['status']=='finished' and not c.execute('SELECT 1 FROM players WHERE game_id=? AND step=8',(gid,)).fetchone():c.execute("UPDATE games SET status='running' WHERE id=?",(gid,))
  elif kind=='new':c.execute("INSERT INTO games(status) VALUES('registration')")
  else:return jsonify(error='Action impossible dans cet état'),409
 return jsonify(ok=True)
@app.get('/api/mod/players.csv')
@mod
def export():
 import csv,io
 with conn() as c:
  g=game(c);ps=c.execute('SELECT display,step FROM players WHERE game_id=? ORDER BY step DESC',(g['id'],)).fetchall()
 out=io.StringIO();writer=csv.writer(out);writer.writerow(['Viewer','Étapes validées']);writer.writerows((p['display'],p['step']) for p in ps)
 from flask import Response
 return Response(out.getvalue(),mimetype='text/csv',headers={'Content-Disposition':'attachment; filename=classement_gotham.csv'})
if __name__=='__main__':
 if os.getenv('ENABLE_CHAT_BOT','false').lower()=='true':
  from bot import run_bot
  threading.Thread(target=run_bot,args=(join_player,DB,BROADCASTER,os.getenv('PUBLIC_BASE_URL','http://localhost:5000')),daemon=True).start()
 app.run(host='127.0.0.1',port=int(os.getenv('PORT',5000)),debug=False)
