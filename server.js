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
app.post('/api/reviews',rateLimit({windowMs:60*60*1000,limit:5,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{try{const b=req.body||{};const name=String(b.name||'').trim().replace(/[\x00-\x1F\x7F]/g,'').slice(0,80);const reviewText=String(b.text||'').trim().replace(/[\x00-\x1F\x7F]/g,'').slice(0,1200);const rating=Number(b.rating);if(name.length<2)return res.status(400).json({ok:false,error:'Укажите имя (не менее 2 символов)'});if(!Number.isInteger(rating)||rating<1||rating>5)return res.status(400).json({ok:false,error:'Выберите оценку от 1 до 5'});if(reviewText.length<10)return res.status(400).json({ok:false,error:'Отзыв должен содержать не менее 10 символов'});const q=await pool.query('INSERT INTO reviews(author_name,rating,review_text) VALUES($1,$2,$3) RETURNING id,author_name AS name,rating,review_text AS text,created_at',[name,rating,reviewText]);res.status(201).json({ok:true,review:q.rows[0]});}catch(err){console.error('Review save failed:',err);res.status(500).json({ok:false,error:'Не удалось сохранить отзыв. Попробуйте позже'});}});
app.get('/api/site-content',async(req,res)=>{try{const settings=Object.fromEntries((await pool.query('SELECT key,value FROM site_settings')).rows.map(x=>[x.key,x.value]));const items=(await pool.query("SELECT id,section,title,description,price,image_url,sort_order FROM site_content_items WHERE is_active=true ORDER BY sort_order,id")).rows;res.json({settings,items});}catch(err){console.error('Site content read failed:',err);res.status(500).json({error:'Не удалось загрузить содержимое сайта'});}});
app.get('/api/properties',async(req,res)=>{const q=await pool.query("SELECT id,title,property_type,price,address,area,rooms,description,image_urls FROM properties WHERE status='published' ORDER BY created_at DESC");res.json(q.rows);});
app.get('/api/admin/summary',admin,async(req,res)=>{const q=await pool.query("SELECT (SELECT count(*) FROM properties)::int AS properties,(SELECT count(*) FROM properties WHERE status='published')::int AS active,(SELECT count(*) FROM requests)::int AS requests,(SELECT count(*) FROM requests WHERE status='new')::int AS fresh");res.json(q.rows[0]);});
app.get('/api/admin/properties',admin,async(req,res)=>res.json((await pool.query('SELECT * FROM properties ORDER BY created_at DESC')).rows));
app.post('/api/admin/properties',admin,async(req,res)=>{const b=req.body||{};const q=await pool.query('INSERT INTO properties(title,property_type,price,address,area,rooms,description,image_urls,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[b.title,b.property_type||'Квартира',b.price||null,b.address||null,b.area||null,b.rooms||null,b.description||'',Array.isArray(b.image_urls)?b.image_urls:[],b.status||'draft']);res.status(201).json(q.rows[0]);});
app.put('/api/admin/properties/:id',admin,async(req,res)=>{const b=req.body||{};const q=await pool.query('UPDATE properties SET title=$1,property_type=$2,price=$3,address=$4,area=$5,rooms=$6,description=$7,image_urls=$8,status=$9,updated_at=now() WHERE id=$10 RETURNING *',[b.title,b.property_type,b.price||null,b.address||null,b.area||null,b.rooms||null,b.description||'',Array.isArray(b.image_urls)?b.image_urls:[],b.status||'draft',req.params.id]);q.rowCount?res.json(q.rows[0]):res.status(404).json({error:'Не найдено'});});
app.delete('/api/admin/properties/:id',admin,async(req,res)=>{await pool.query('DELETE FROM properties WHERE id=$1',[req.params.id]);res.json({ok:true});});
app.get('/api/admin/requests',admin,async(req,res)=>res.json((await pool.query('SELECT r.*,p.title AS property_title FROM requests r LEFT JOIN properties p ON p.id=r.property_id ORDER BY r.created_at DESC')).rows));
app.patch('/api/admin/requests/:id',admin,async(req,res)=>{const q=await pool.query("UPDATE requests SET status=$1 WHERE id=$2 RETURNING *",[req.body.status,req.params.id]);q.rowCount?res.json(q.rows[0]):res.status(404).json({error:'Не найдено'});});
app.get('/api/admin/content-items',admin,async(req,res)=>res.json((await pool.query('SELECT * FROM site_content_items ORDER BY section,sort_order,id')).rows));
app.post('/api/admin/content-items',admin,async(req,res)=>{const b=req.body||{};const section=String(b.section||'services').slice(0,40),title=String(b.title||'').trim().slice(0,160);if(!title)return res.status(400).json({error:'Укажите название'});const q=await pool.query('INSERT INTO site_content_items(section,title,description,price,image_url,sort_order,is_active) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[section,title,String(b.description||'').slice(0,1200),String(b.price||'').slice(0,80),String(b.image_url||'').slice(0,1000),Number(b.sort_order)||0,b.is_active!==false]);res.status(201).json(q.rows[0]);});
app.put('/api/admin/content-items/:id',admin,async(req,res)=>{const b=req.body||{};const title=String(b.title||'').trim().slice(0,160);if(!title)return res.status(400).json({error:'Укажите название'});const q=await pool.query('UPDATE site_content_items SET section=$1,title=$2,description=$3,price=$4,image_url=$5,sort_order=$6,is_active=$7,updated_at=now() WHERE id=$8 RETURNING *',[String(b.section||'services').slice(0,40),title,String(b.description||'').slice(0,1200),String(b.price||'').slice(0,80),String(b.image_url||'').slice(0,1000),Number(b.sort_order)||0,b.is_active!==false,req.params.id]);q.rowCount?res.json(q.rows[0]):res.status(404).json({error:'Элемент не найден'});});
app.delete('/api/admin/content-items/:id',admin,async(req,res)=>{const q=await pool.query('DELETE FROM site_content_items WHERE id=$1',[req.params.id]);q.rowCount?res.json({ok:true}):res.status(404).json({error:'Элемент не найден'});});
app.get('/api/admin/settings',admin,async(req,res)=>res.json(Object.fromEntries((await pool.query('SELECT key,value FROM site_settings')).rows.map(x=>[x.key,x.value]))));
app.put('/api/admin/settings',admin,async(req,res)=>{for(const [key,value] of Object.entries(req.body||{})){if(typeof value==='string'&&value.length<=500)await pool.query('INSERT INTO site_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()',[key,value]);}res.json({ok:true});});
app.post('/api/requests',rateLimit({windowMs:60*60*1000,limit:10}),async(req,res)=>{try{const b=req.body||{};if(typeof b.client_name!=='string'||!b.client_name.trim()||typeof b.phone!=='string'||!b.phone.trim())return res.status(400).json({ok:false,error:'Укажите имя и телефон'});const q=await pool.query('INSERT INTO requests(client_name,phone,email,message,property_id) VALUES($1,$2,$3,$4,$5) RETURNING id',[b.client_name.trim().slice(0,150),b.phone.trim().slice(0,40),String(b.email||'').slice(0,200),String(b.message||'').slice(0,2000),b.property_id||null]);console.log('New website request saved:',q.rows[0].id);res.status(201).json({ok:true,id:q.rows[0].id});}catch(err){console.error('Request save failed:',err);res.status(500).json({ok:false,error:'Ошибка сохранения заявки. Попробуйте позже.'});}});
app.use(express.static(path.join(__dirname)));
app.get('/health',async(_,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,database:true});}catch(e){res.status(503).json({ok:false,database:false});}});
async function initializeDatabase(){
 await pool.query(`
  CREATE TABLE IF NOT EXISTS site_content_items (
    id BIGSERIAL PRIMARY KEY,
    section TEXT NOT NULL DEFAULT 'services',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )
 `);
 await pool.query(`
  INSERT INTO properties(title,property_type,price,area,rooms,description,image_urls,status)
  SELECT v.title,v.property_type,v.price,v.area,v.rooms,v.description,ARRAY[v.image_url]::text[],'published'
  FROM (VALUES
   ('Современный особняк','Дом',350000,450,5,'Современный дом с бассейном и просторными комнатами','https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=82'),
   ('Коттедж у озера','Коттедж',180000,280,4,'Загородный коттедж у воды с участком','https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1000&q=82'),
   ('Лофт в центре','Квартира',95000,95,2,'Просторный лофт в центральной части города','https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=82'),
   ('Пентхаус с террасой','Квартира',220000,160,3,'Пентхаус с большой открытой террасой','https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1000&q=82'),
   ('Дом в сосновом бору','Дом',150000,320,4,'Дом в окружении соснового леса с большим участком','https://images.unsplash.com/photo-1600607687644-c7171b42498f?auto=format&fit=crop&w=1000&q=82'),
   ('Студия у парка','Квартира',45000,42,1,'Компактная студия рядом с парковой зоной','https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=82')
  ) AS v(title,property_type,price,area,rooms,description,image_url)
  WHERE NOT EXISTS (SELECT 1 FROM properties)
 `);
 await pool.query(`
  INSERT INTO site_content_items(section,title,description,sort_order)
  SELECT v.section,v.title,v.description,v.sort_order
  FROM (VALUES
   ('services','Аренда домов','Загородные дома и коттеджи для длительного проживания и сезонной аренды',1),
   ('services','Аренда квартир','Современные квартиры в центре и спальных районах на любой срок',2),
   ('services','Юридическое сопровождение','Полная проверка документов, составление договоров, защита интересов',3),
   ('services','Подбор объектов','Индивидуальный подбор по вашим критериям с учётом всех пожеланий',4)
  ) AS v(section,title,description,sort_order)
  WHERE NOT EXISTS (SELECT 1 FROM site_content_items WHERE section='services')
 `);
 await pool.query(`
  INSERT INTO site_settings(key,value) VALUES
   ('phone','+7 (999) 123-45-67'),('email','maison.noir.office@gmail.com'),
   ('address','г. Сыктывкар, ул. Оплеснина, д. 65/2'),
   ('weekday_hours','Пн-Пт: 09:00-20:00'),('weekend_hours','Сб-Вс: 10:00-18:00'),
   ('hero_title','АРЕНДА КВАРТИР И ДОМОВ'),
   ('hero_description','Подбираем жильё, которое соответствует вашему стилю жизни. Проверенные объекты, прозрачные условия, сопровождение на каждом этапе.')
  ON CONFLICT(key) DO NOTHING
 `);
 await pool.query(`
  CREATE TABLE IF NOT EXISTS reviews (
    id BIGSERIAL PRIMARY KEY,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )
 `);
 await pool.query('CREATE INDEX IF NOT EXISTS reviews_created_at_idx ON reviews(created_at DESC)');
}
initializeDatabase()
 .then(()=>app.listen(PORT,'0.0.0.0',()=>console.log('MAISON NOIR server listening on '+PORT)))
 .catch(err=>{console.error('Database initialization failed:',err);process.exit(1);});
