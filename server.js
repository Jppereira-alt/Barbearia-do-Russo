require('dotenv').config();
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const path = require('path');
const app = express();
const port = Number(process.env.PORT || 3000);
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new Error('Configure SESSION_SECRET com pelo menos 32 caracteres.');
if (!process.env.ADMIN_PASSWORD_HASH) throw new Error('Configure ADMIN_PASSWORD_HASH.');
const db = new Database(path.join(__dirname, 'data.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`CREATE TABLE IF NOT EXISTS bookings (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, service TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, note TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'confirmado', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(date,time));`);
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"],fontSrc:["'self'","https://fonts.gstatic.com"],imgSrc:["'self'","data:","https://images.unsplash.com"],scriptSrc:["'self'"],frameSrc:["https://www.google.com"],connectSrc:["'self'"]}},referrerPolicy:{policy:'strict-origin-when-cross-origin'}}));
app.use(express.json({limit:'12kb'}));
app.use(express.urlencoded({extended:false,limit:'12kb'}));
app.use(session({store:new SQLiteStore({db:'sessions.sqlite',dir:__dirname,table:'sessions'}),name:'russo.sid',secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:1000*60*60*4}}));
const limiter=rateLimit({windowMs:15*60*1000,limit:80,standardHeaders:'draft-7',legacyHeaders:false});app.use('/api',limiter);
const loginLimiter=rateLimit({windowMs:15*60*1000,limit:5,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Muitas tentativas. Aguarde alguns minutos.'}});app.use('/api/admin/login',loginLimiter);
app.use((req,res,next)=>{if(['POST','PUT','PATCH','DELETE'].includes(req.method)){const origin=req.get('origin');const base=process.env.BASE_URL;if(origin && base && origin!==base)return res.status(403).json({error:'Origem não permitida.'});}next()});
function csrf(req,res,next){if(!req.session.csrf)req.session.csrf=crypto.randomBytes(32).toString('hex');res.set('Cache-Control','no-store');res.json({token:req.session.csrf})}
function checkCsrf(req,res,next){const token=req.get('x-csrf-token');if(!token||!req.session.csrf||!crypto.timingSafeEqual(Buffer.from(token),Buffer.from(req.session.csrf)))return res.status(403).json({error:'Sessão expirada. Atualize a página.'});next()}
const services={'Corte com navalha':30,'Corte sem navalha':25,'Corte social':10};
function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;const d=new Date(`${s}T12:00:00`);return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s&&s>=new Date().toISOString().slice(0,10)}
function slots(date){const day=new Date(`${date}T12:00:00`).getDay();const out=[];const ranges=day===0?[[8,12]]:[[8,12],[16,20]];for(const [a,b] of ranges)for(let h=a;h<b;h++)for(const m of [0,30])out.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);return out}
app.get('/api/csrf',csrf);
app.get('/api/availability',(req,res)=>{const date=req.query.date;if(!validDate(date))return res.status(400).json({error:'Data inválida.'});const taken=db.prepare("SELECT time FROM bookings WHERE date=? AND status!='cancelado'").all(date).map(x=>x.time);res.json({slots:slots(date).filter(t=>!taken.includes(t))})});
app.post('/api/bookings',checkCsrf,(req,res)=>{const {name,phone,service,date,time,note=''}=req.body||{};if(typeof name!=='string'||name.trim().length<2||name.trim().length>80)return res.status(400).json({error:'Informe um nome válido.'});if(typeof phone!=='string'||!/^[0-9()+ .-]{10,20}$/.test(phone))return res.status(400).json({error:'Informe um telefone válido.'});if(!Object.hasOwn(services,service))return res.status(400).json({error:'Serviço inválido.'});if(!validDate(date)||!slots(date).includes(time))return res.status(400).json({error:'Data ou horário fora do funcionamento.'});if(typeof note!=='string'||note.length>300)return res.status(400).json({error:'Observação muito longa.'});try{const info=db.prepare('INSERT INTO bookings(name,phone,service,date,time,note) VALUES(?,?,?,?,?,?)').run(name.trim(),phone.trim(),service,date,time,note.trim());res.status(201).json({ok:true,id:info.lastInsertRowid,price:services[service]})}catch(e){if(String(e.code).includes('SQLITE_CONSTRAINT'))return res.status(409).json({error:'Esse horário acabou de ser reservado. Escolha outro.'});res.status(500).json({error:'Não foi possível concluir o agendamento.'})}});
function admin(req,res,next){if(!req.session.admin)return res.status(401).json({error:'Acesso restrito.'});next()}
app.post('/api/admin/login',checkCsrf,async(req,res)=>{const {username,password}=req.body||{};const ok=typeof username==='string'&&typeof password==='string'&&username===process.env.ADMIN_USER&&await bcrypt.compare(password,process.env.ADMIN_PASSWORD_HASH);if(!ok)return res.status(401).json({error:'Usuário ou senha inválidos.'});req.session.regenerate(err=>{if(err)return res.status(500).json({error:'Falha ao iniciar sessão.'});req.session.admin=true;req.session.csrf=crypto.randomBytes(32).toString('hex');res.json({ok:true,csrf:req.session.csrf})})});
app.post('/api/admin/logout',admin,checkCsrf,(req,res)=>req.session.destroy(()=>res.clearCookie('russo.sid').json({ok:true})));
app.get('/api/admin/bookings',admin,(req,res)=>{const date=req.query.date;const rows=date&&/^\d{4}-\d{2}-\d{2}$/.test(date)?db.prepare('SELECT * FROM bookings WHERE date=? ORDER BY time').all(date):db.prepare('SELECT * FROM bookings ORDER BY date DESC,time LIMIT 300').all();res.json({bookings:rows})});
app.patch('/api/admin/bookings/:id',admin,checkCsrf,(req,res)=>{const {status}=req.body||{};if(!['confirmado','concluido','cancelado'].includes(status))return res.status(400).json({error:'Status inválido.'});const info=db.prepare('UPDATE bookings SET status=? WHERE id=?').run(status,Number(req.params.id));if(!info.changes)return res.status(404).json({error:'Agendamento não encontrado.'});res.json({ok:true})});
app.get('/painel',(req,res)=>res.sendFile(path.join(__dirname,'public','admin.html')));
app.use(express.static(path.join(__dirname,'public'),{extensions:['html'],maxAge:process.env.NODE_ENV==='production'?'1d':0}));
app.use((req,res)=>res.status(404).send('Página não encontrada.'));
app.listen(port,()=>console.log(`Barbearia do Russo disponível em http://localhost:${port}`));
