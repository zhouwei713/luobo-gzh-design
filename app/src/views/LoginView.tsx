import {useEffect,useState,type FormEvent} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Bookmark,Eye,EyeOff,Loader2,PenTool,ShieldCheck} from 'lucide-react';
import {getAuthConfig,login,register,resetPassword,sendVerificationCode} from '../services/authService';
import './login.css';

export default function LoginView(){
 const navigate=useNavigate(),location=useLocation();
 const requested=(location.state as {from?:unknown}|null)?.from;
 let from='/';
 if(typeof requested==='string'){try{const target=new URL(requested,window.location.origin);if(target.origin===window.location.origin&&target.pathname!=='/login')from=target.pathname+target.search+target.hash;}catch{/* Return to the editor for invalid paths. */}}
 const [mode,setMode]=useState<'login'|'register'|'reset'>('login'),[email,setEmail]=useState(''),[code,setCode]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('');
 const [visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[sendingCode,setSendingCode]=useState(false),[cooldown,setCooldown]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [emailVerificationRequired,setEmailVerificationRequired]=useState(true);

 useEffect(()=>{
  let active=true;
  void getAuthConfig().then(cfg=>{if(active)setEmailVerificationRequired(cfg.emailVerificationRequired);});
  return()=>{active=false;};
 },[]);

 useEffect(()=>{
  if(cooldown<=0)return;
  const timer=window.setTimeout(()=>setCooldown(value=>Math.max(0,value-1)),1000);
  return()=>window.clearTimeout(timer);
 },[cooldown]);

 const switchMode=(next:'login'|'register'|'reset')=>{
  setMode(next);setError('');setNotice('');setConfirm('');
  if(next==='login')setCode('');
 };

 const handleSendCode=async()=>{
  if(sendingCode||cooldown>0||busy)return;
  const normalized=email.trim();
  if(!normalized||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)){setError('请先输入有效的邮箱地址');return;}
  setSendingCode(true);setError('');setNotice('');
  try{
   const result=await sendVerificationCode(normalized,mode==='reset'?'reset_password':'register');
   setCooldown(result.cooldownSeconds||60);
   setNotice(result.message||`验证码已发送到 ${normalized}，${result.expiresMinutes} 分钟内有效。`);
  }catch(e){setError(e instanceof Error?e.message:'发送验证码失败，请稍后重试');}
  finally{setSendingCode(false);}
 };

 const submit=async(event:FormEvent)=>{
  event.preventDefault();if(busy)return;setError('');setNotice('');
  if(mode==='register'||mode==='reset'){
   if((mode==='reset'||emailVerificationRequired)&&!/^\d{6}$/.test(code.trim())){setError('请输入 6 位数字验证码');return;}
   if(password.length<8||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)){setError('密码至少8位，需同时包含字母和数字');return;}
   if(password!==confirm){setError('两次输入的密码不一致');return;}
  }
  setBusy(true);
  try{
   if(mode==='register'){
    await register(email.trim(),password,emailVerificationRequired?code.trim():undefined);
    navigate(from,{replace:true});
   }else if(mode==='reset'){
    await resetPassword(email.trim(),code.trim(),password);
    setMode('login');setPassword('');setConfirm('');setCode('');setCooldown(0);
    setNotice('密码已重置，请使用新密码登录。');
   }else{
    await login(email.trim(),password);
    navigate(from,{replace:true});
   }
  }catch(e){setError(e instanceof Error?e.message:'暂时无法登录，请稍后再试');}
  finally{setBusy(false);}
 };

 const showCodeField=mode==='reset'||(mode==='register'&&emailVerificationRequired);

 return <main className="login-page"><header className="login-header"><Link to="/" className="login-brand"><span><PenTool size={23}/></span><strong>公众号工作台<small>CREATOR WORKSPACE</small></strong></Link><Link to="/" className="login-back"><ArrowLeft size={15}/>返回排版</Link></header>
  <div className="login-layout"><section className="login-intro"><span className="login-eyebrow">YOUR CREATIVE SPACE</span><h1>把灵感留下，<br/>把文章写好。</h1><p>从写好正文，到调整文章的样式，<br/>让每一次创作都有一个安放的地方。</p><div className="login-paper"><div className="login-paper-top"><PenTool size={17}/><span>下一篇，从这里开始</span></div><div className="login-paper-rule"/><h2>把内容写好，<br/>把样子交给这里。</h2><div className="login-paper-lines"><i/><i/><i/></div><footer><Bookmark size={14}/>登录后可将正文保存到「我的文章」</footer></div><p className="login-local-note">草稿按账号保存在当前浏览器，访客草稿可手动带入。</p></section>
  <section className="login-card" aria-label="账号登录"><div className="login-card-heading"><span className="login-eyebrow">WELCOME TO YOUR WORKSPACE</span><h2>{mode==='login'?'登录你的工作台':mode==='register'?'创建你的账号':'重置密码'}</h2><p>{mode==='login'?'登录同一账号，即可在「我的文章」跨设备保存和继续编辑。':mode==='register'?'使用邮箱创建账号，在「我的文章」保存和管理正文。':'通过邮箱验证码设置新密码，重置后其他设备需重新登录。'}</p></div>
   {mode!=='reset'&&<div className="login-switch" role="group" aria-label="账号操作">{(['login','register'] as const).map(value=><button key={value} type="button" aria-pressed={mode===value} disabled={busy} onClick={()=>switchMode(value)}>{value==='login'?'登录':'注册'}</button>)}</div>}
   <form onSubmit={submit} className="login-form"><label htmlFor="login-email">邮箱地址</label><input id="login-email" type="email" autoComplete="username" required value={email} disabled={busy} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
    {showCodeField&&<><label htmlFor="login-code">邮箱验证码</label><div className="login-code-row"><input id="login-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} disabled={busy} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="6位数字验证码"/><button type="button" className="login-code-button" disabled={busy||sendingCode||cooldown>0} onClick={()=>void handleSendCode()}>{sendingCode?'发送中…':cooldown>0?`${cooldown}s 后重发`:'获取验证码'}</button></div></>}
    <div className="login-forgot-row"><label htmlFor="login-password">{mode==='reset'?'新密码':'密码'}</label>{mode==='login'&&<button type="button" className="login-link-button" disabled={busy} onClick={()=>switchMode('reset')}>忘记密码？</button>}</div>
    <div className="login-password"><input id="login-password" type={visible?'text':'password'} autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?1:8} required value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} placeholder={mode==='login'?'请输入密码':'至少8位，包含字母和数字'}/><button type="button" aria-label={visible?'隐藏密码':'显示密码'} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>
    {(mode==='register'||mode==='reset')&&<><label htmlFor="login-confirm">{mode==='reset'?'确认新密码':'确认密码'}</label><input id="login-confirm" type={visible?'text':'password'} autoComplete="new-password" required value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)} placeholder="再次输入密码"/></>}
    {notice&&<p className="login-notice" role="status">{notice}</p>}
    {error&&<p className="login-error" role="alert">{error}</p>}
    <button className="login-submit" type="submit" disabled={busy}>{busy?<><Loader2 size={17} className="login-spinner"/>正在处理…</>:<>{mode==='login'?'登录':mode==='register'?'注册并登录':'重置密码'}<ArrowRight size={16}/></>}</button>
    {mode==='reset'&&<button type="button" className="login-back-to-login" disabled={busy} onClick={()=>switchMode('login')}>返回登录</button>}
   </form><p className="login-account-note"><ShieldCheck size={15}/>本机草稿自动保存；点击「保存文章」即可存入云端「我的文章」。</p>
  </section></div><footer className="login-footer">写作 · 排版 · 导出</footer>
 </main>;
}
