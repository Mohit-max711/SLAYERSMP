const crypto=require("crypto");
const sign=(p)=>crypto.createHmac("sha256",process.env.SESSION_SECRET||"").update(p).digest("hex");
function valid(req){const raw=(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("slayersmp_admin="))?.slice(15);if(!raw)return false;const [exp,sig]=raw.split(".");if(!exp||!sig||Number(exp)<Date.now())return false;const want=sign(exp);return Buffer.from(sig).length===Buffer.from(want).length&&crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(want));}
module.exports=async(req,res)=>{
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
 const {action,password}=req.body||{};
 if(!process.env.ADMIN_PASSWORD||!process.env.SESSION_SECRET)return res.status(503).json({error:"Admin configuration missing. Set ADMIN_PASSWORD and SESSION_SECRET in Vercel Environment Variables."});
 if(action==="login"){
  const a=Buffer.from(String(password||"")),b=Buffer.from(process.env.ADMIN_PASSWORD);
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b)){await new Promise(r=>setTimeout(r,600));return res.status(401).json({error:"Incorrect password"});}
  const expiry=String(Date.now()+8*60*60*1000),value=expiry+"."+sign(expiry);
  res.setHeader("Set-Cookie","slayersmp_admin="+value+"; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800");
  return res.status(200).json({ok:true});
 }
 if(action==="check")return valid(req)?res.status(200).json({ok:true}):res.status(401).json({error:"Not logged in"});
 if(action==="logout"){res.setHeader("Set-Cookie","slayersmp_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");return res.status(200).json({ok:true});}
 return res.status(400).json({error:"Unknown action"});
};