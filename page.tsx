import Link from "next/link";
const Logo=()=><svg width="56" height="56" viewBox="0 0 64 64" aria-label="MASTER YOUSEF AI"><path d="M10 22l11 9 11-17 11 17 11-9-4 18H14z" fill="#D4AF37"/><path d="M14 44h36l-6 14H20z" fill="#8B0F1E" stroke="#D4AF37"/><path d="M24 50l4-3 4 2 4-2 4 3-8 5z" fill="#D4AF37"/></svg>;
const faq=[["چگونه شروع کنم؟ / How do I start?","ثبت‌نام کنید و وارد گفتگو با MASTER AI شوید. / Register and open the chat."],["سهمیه چگونه کار می‌کند؟ / How do quotas work?","هر پیام موفق از سهمیه ماهانه شما کم می‌شود. / Each successful reply uses one monthly credit."]];
export default function Home(){return(<main className="max-w-5xl mx-auto px-5">
<header className="flex items-center justify-between py-5"><div className="flex items-center gap-3"><Logo/><b className="text-gold text-xl">MASTER YOUSEF AI</b></div>
<nav className="flex gap-3"><Link href="/login" className="px-4 py-2">Login / ورود</Link><Link href="/login?mode=register" className="gold">Register / ثبت‌نام</Link></nav></header>
<section className="py-24 text-center"><h1 className="text-4xl md:text-6xl font-bold text-gold tracking-wide">YOUR INTELLIGENCE.<br/>YOUR EMPIRE.</h1>
<p className="mt-6 max-w-xl mx-auto opacity-80">MASTER AI — دستیار هوشمند فارسی و انگلیسی با پاسخ‌های زنده، تاریخچه گفتگو و سهمیه شفاف.</p>
<Link href="/chat" className="gold inline-block mt-8">Open MASTER AI</Link></section>
<section className="grid md:grid-cols-3 gap-4 pb-16">{[["Streaming chat","پاسخ زنده از ارائه‌دهنده واقعی هوش مصنوعی"],["Private history","تاریخچه گفتگو فقط برای شماست (RLS)"],["Clear quota","مصرف و سهمیه واقعی از پایگاه داده"]].map(([t,d])=><div key={t} className="glass p-6"><h3 className="text-gold font-bold">{t}</h3><p className="mt-2 opacity-75 text-sm">{d}</p></div>)}</section>
<section className="pb-16"><h2 className="text-2xl text-gold mb-4">FAQ / سوالات متداول</h2>{faq.map(([q,a])=><details key={q} className="glass p-4 mb-3"><summary className="cursor-pointer">{q}</summary><p className="mt-2 opacity-75">{a}</p></details>)}</section>
<section className="glass p-6 mb-16"><h2 className="text-gold text-xl">Contact / پشتیبانی</h2><p className="mt-2"><a className="underline" href="https://t.me/Kmnbvczx0090">Support</a> · <a className="underline" href="https://t.me/vpnstan1">Telegram channel</a></p></section>
<footer className="py-8 text-center text-sm opacity-70 border-t border-gold/20">Built by MASTER YOUSEF.</footer></main>)}
