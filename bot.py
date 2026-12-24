"""Optional Twitch IRC bot. Twitch bot token must have chat:read and chat:edit scopes."""
import os,time,sqlite3,threading,websocket
from urllib.parse import quote

def run_bot(join_player,db,broadcaster,base_url):
 login=os.getenv('BOT_LOGIN','').lower();token=os.getenv('BOT_OAUTH_TOKEN','')
 if not login or not token:return
 if not token.startswith('oauth:'):token='oauth:'+token
 while True:
  ws=None
  try:
   ws=websocket.create_connection('wss://irc-ws.chat.twitch.tv:443',timeout=75)
   ws.send('PASS '+token+'\r\n');ws.send('NICK '+login+'\r\n');ws.send('CAP REQ :twitch.tv/tags\r\n');ws.send('JOIN #'+broadcaster+'\r\n')
   while True:
    raw=ws.recv()
    for line in raw.split('\r\n'):
     if line.startswith('PING'):ws.send('PONG :tmi.twitch.tv\r\n');continue
     if ' PRIVMSG ' not in line:continue
     prefix,body=line.split(' PRIVMSG ',1)
     if ' :' not in body:continue
     msg=body.split(' :',1)[1].strip().lower()
     tags=prefix.split(' ',1)[0] if prefix.startswith('@') else ''
     fields=dict(item.split('=',1) for item in tags[1:].split(';') if '=' in item)
     uid=fields.get('user-id');display=fields.get('display-name','')
     if not uid or not display:continue
     if msg=='!nid':
      ok,reply=join_player(uid,display.lower(),display)
      ws.send('PRIVMSG #'+broadcaster+' :@'+display+' '+reply+'\r\n')
     elif msg in ('!parcours','!carte'):
      ws.send('PRIVMSG #'+broadcaster+' :@'+display+' consulte ta mission sur '+base_url+' (connexion Twitch requise).\r\n')
  except Exception as e:print('Bot Twitch: reconnexion après erreur:',str(e)[:120],flush=True)
  finally:
   if ws:
    try:ws.close()
    except Exception:pass
  time.sleep(10)
