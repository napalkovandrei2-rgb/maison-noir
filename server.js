const express=require('express');
const session=require('express-session');
const rateLimit=require('express-rate-limit');
const bcrypt=require('bcryptjs');
const {Pool}=require('pg');
const path=require('path');
const app=express();
const pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false},max:5});
const PORT=process.env.PORT||3000;
const adminPasswordHash=bcrypt.hashSync(process.env.ADMIN_PASSWORD,12);
if(!process.env.ADMIN_PASSWORD||!process.env.SESSION_SECRET||!process.env.DATABASE_URL){throw new Error('Set DATABASE_URL, ADMIN_PASSWORD and SESSION_SECRET environment variables');}
app.set('trust proxy',1);
app.use((req,res,next)=>{res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');if(req.method==='OPTIONS')return res.sendStatus(204);next();});
app.use(express.json({limit:'1mb'}));
app.use(session({name:'mn_admin',secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'strict',secure:true,maxAge:8*60*60*1000}}));
const loginLimiter=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false});
const admin=(req,res,next)=>req.session&&req.session.admin===true?next():res.status(401).json({error:'Требуется вход'});
app.post('/api/admin/login',loginLimiter,async(req,res)=>{const {password}=req.body||{};if(typeof password!=='string'||password.length>200||!await bcrypt.compare(password,adminPasswordHash)){return res.status(401).json({error:'Неверный пароль'});}req.session.admin=true;res.json({ok:true});});
app.post('/api/admin/logout',(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/api/admin/me',(req,res)=>res.json({authenticated:req.session?.admin===true}));
// Public reviews are stored in the PostgreSQL database.
app.get('/api/reviews',async(req,res)=>{try{const q=await pool.query('SELECT id,author_name AS name,rating,review_text AS text,created_at FROM reviews ORDER BY created_at DESC LIMIT 100');res.json({reviews:q.rows});}catch(err){console.error('Reviews read failed:',err);res.status(500).json({error:'Не удалось загрузить отзывы'});}});
app.post('/api/reviews',rateLimit({windowMs:60*60*1000,limit:5,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{try{const b=req.body||{};const name=String(b.name||'').trim().replace(/[\\u0000-\\u001f\\u007f]/g,'').slice(0,80);const reviewText=String(b.text||'').trim().replace(/[\\u0000-\\u001f\\u007f]/g,'').slice(0,1200);const rating=Number(b.rating);if(name.length<2)return res.status(400).json({ok:false,error:'Укажите имя (не менее 2 символов)'});if(!Number.isInteger(rating)||rating<1||rating>5)return res.status(400).json({ok:false,error:'Выберите оценку от 1 до 5'});if(reviewText.length<10)return res.status(400).json({ok:false,error:'Отзыв должен содержать не менее 10 символов'});const q=await pool.query('INSERT INTO reviews(author_name,rating,review_text) VALUES($1,$2,$3) RETURNING id,author_name AS name,rating,review_text AS text,created_at',[name,rating,reviewText]);res.status(201).json({ok:true,review:q.rows[0]});}catch(err){console.error('Review save failed:',err);res.status(500).json({ok:false,error:'Не удалось сохранить отзыв. Попробуйте позже'});}});
app.get('/api/properties',async(req,res)=>{const q=await pool.query("SELECT id,title,property_type,price,address,area,rooms,description,image_urls FROM properties WHERE status='published' ORDER BY created_at DESC");res.json(q.rows);});
app.get('/api/admin/summary',admin,async(req,res)=>{const q=await pool.query("SELECT (SELECT count(*) FROM properties)::int AS properties,(SELECT count(*) FROM properties WHERE status='published')::int AS active,(SELECT count(*) FROM requests)::int AS requests,(SELECT count(*) FROM requests WHERE status='new')::int AS fresh");res.json(q.rows[0]);});
app.get('/api/admin/properties',admin,async(req,res)=>res.json((await pool.query('SELECT * FROM properties ORDER BY created_at DESC')).rows));
app.post('/api/admin/properties',admin,async(req,res)=>{const b=req.body||{};const q=await pool.query('INSERT INTO properties(title,property_type,price,address,area,rooms,description,image_urls,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[b.title,b.property_type||'Квартира',b.price||null,b.address||null,b.area||null,b.rooms||null,b.description||'',Array.isArray(b.image_urls)?b.image_urls:[],b.status||'draft']);res.status(201).json(q.rows[0]);});
app.put('/api/admin/properties/:id',admin,async(req,res)=>{const b=req.body||{};const q=await pool.query('UPDATE properties SET title=$1,property_type=$2,price=$3,address=$4,area=$5,rooms=$6,description=$7,image_urls=$8,status=$9,updated_at=now() WHERE id=$10 RETURNING *',[b.title,b.property_type,b.price||null,b.address||null,b.area||null,b.rooms||null,b.description||'',Array.isArray(b.image_urls)?b.image_urls:[],b.status||'draft',req.params.id]);q.rowCount?res.json(q.rows[0]):res.status(404).json({error:'Не найдено'});});
app.delete('/api/admin/properties/:id',admin,async(req,res)=>{await pool.query('DELETE FROM properties WHERE id=$1',[req.params.id]);res.json({ok:true});});
app.get('/api/admin/requests',admin,async(req,res)=>res.json((await pool.query('SELECT r.*,p.title AS property_title FROM requests r LEFT JOIN properties p ON p.id=r.property_id ORDER BY r.created_at DESC')).rows));
app.patch('/api/admin/requests/:id',admin,async(req,res)=>{const q=await pool.query("UPDATE requests SET status=$1 WHERE id=$2 RETURNING *",[req.body.status,req.params.id]);q.rowCount?res.json(q.rows[0]):res.status(404).json({error:'Не найдено'});});
app.get('/api/admin/settings',admin,async(req,res)=>res.json(Object.fromEntries((await pool.query('SELECT key,value FROM site_settings')).rows.map(x=>[x.key,x.value]))));
app.put('/api/admin/settings',admin,async(req,res)=>{for(const [key,value] of Object.entries(req.body||{})){if(typeof value==='string'&&value.length<=500)await pool.query('INSERT INTO site_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()',[key,value]);}res.json({ok:true});});
app.post('/api/requests',rateLimit({windowMs:60*60*1000,limit:10}),async(req,res)=>{try{const b=req.body||{};if(typeof b.client_name!=='string'||!b.client_name.trim()||typeof b.phone!=='string'||!b.phone.trim())return res.status(400).json({ok:false,error:'Укажите имя и телефон'});const q=await pool.query('INSERT INTO requests(client_name,phone,email,message,property_id) VALUES($1,$2,$3,$4,$5) RETURNING id',[b.client_name.trim().slice(0,150),b.phone.trim().slice(0,40),String(b.email||'').slice(0,200),String(b.message||'').slice(0,2000),b.property_id||null]);console.log('New website request saved:',q.rows[0].id);res.status(201).json({ok:true,id:q.rows[0].id});}catch(err){console.error('Request save failed:',err);res.status(500).json({ok:false,error:'Ошибка сохранения заявки. Попробуйте позже.'});}});
app.use(express.static(path.join(__dirname)));
app.get('/health',async(_,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,database:true});}catch(e){res.status(503).json({ok:false,database:false});}});
pool.query(`
  CREATE TABLE IF NOT EXISTS reviews (
    id BIGSERIAL PRIMARY KEY,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`).then(()=>pool.query('CREATE INDEX IF NOT EXISTS reviews_created_at_idx ON reviews(created_at DESC)'))
  .then(()=>app.listen(PORT,'0.0.0.0',()=>console.log('MAISON NOIR server listening on '+PORT)))
  .catch(err=>{console.error('Database initialization failed:',err);process.exit(1);});