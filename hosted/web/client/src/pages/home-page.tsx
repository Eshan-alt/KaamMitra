import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Redirect } from "wouter";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, Hammer, HardHat, MapPin, PaintRoller, Search, Sparkles, Users, Wrench, Zap, Handshake, Leaf, LayoutGrid } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import "./market.css";

const trades = [
  ["Construction", HardHat], ["Electrical", Zap], ["Plumbing", Wrench],
  ["Carpentry", Hammer], ["Painting", PaintRoller], ["Housekeeping", Sparkles],
  ["Gardening", Leaf], ["Other", LayoutGrid]
] as const;
const synonyms: Record<string,string> = {
  electrician:"electrical", plumber:"plumbing", carpenter:"carpentry",
  painter:"painting", cleaner:"housekeeping", gardener:"gardening", mason:"construction"
};
type Mode = "jobs" | "workers";
type Result = {id:number; title:string; category:string; location:string; detail?:string; duration?:string};
type SearchParams = {mode:Mode; q:string; city:string; page:number};

export default function HomePage() {
  const {user} = useAuth();
  const [mode,setMode] = useState<Mode>(window.location.hash==="#for-employers"?"workers":"jobs");
  const [q,setQ] = useState("");
  const [city,setCity] = useState("");
  const [filter,setFilter] = useState<SearchParams>();
  const results = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const hiring = mode === "workers";
  const {data,isFetching,isError,refetch} = useQuery<{items:Result[];more:boolean}>({
    queryKey:["discovery",filter], enabled:!!filter, staleTime:15000, retry:1,
    queryFn:async ({signal})=>{
      if (!filter) throw new Error("Missing filters");
      const params = new URLSearchParams({...filter,page:String(filter.page)});
      const response = await fetch("/api/discover?"+params,{signal});
      if (!response.ok) throw new Error("Search unavailable");
      return response.json();
    }
  });
  useEffect(()=>{ if(filter) results.current?.focus(); },[filter]);
  function select(value:Mode) {
    setMode(value); setFilter(undefined); field.current?.focus();
  }
  function search(value=q) {
    const word=value.trim();
    setQ(word);
    setFilter({mode,city:city.trim(),q:Object.hasOwn(synonyms,word.toLowerCase()) ? synonyms[word.toLowerCase()] : word,page:0});
  }
  useEffect(()=>{
    function syncSection(){
      const hash=window.location.hash;
      if(hash==="#for-employers" || hash==="#for-workers"){
        select(hash==="#for-employers" ? "workers" : "jobs");
      } else if(hash) {
        document.getElementById(hash.slice(1))?.scrollIntoView();
      }
    }
    syncSection();
    window.addEventListener("hashchange",syncSection);
    return ()=>window.removeEventListener("hashchange",syncSection);
  },[]);
  const dashboard = "/"+user?.userType+"-dashboard";
  return <div className="km">
    <header><div className="wrap">
      <a className="brand" href="/"><Handshake size={34} strokeWidth={2.5}/><span>Kaam<b>Mitra</b></span></a>
      <nav><button onClick={()=>select("jobs")}>Find work</button><button onClick={()=>select("workers")}>Hire workers</button><a href="#how-it-works">How it works</a></nav>
      <div className="account">{user?<a className="solid" href={dashboard}>My dashboard →</a>:<><a href="/login">Log in</a><a className="solid" href="/register?type=employer">Post a job <ArrowUpRight size={17}/></a></>}</div>
    </div></header>
    <main>
      <section className="hero"><div className="wrap">
        <div className="intro">
          <div className="kicker"><MapPin size={16}/> LOCAL JOBS &amp; SERVICES</div>
          <h1>{hiring ? <>Skilled people.<br/><em>Close to home.</em></> : <>Find work.<br/><em>Hire locally.</em></>}</h1>
          <p>Connect with skilled workers and daily wage jobs in your neighbourhood.</p>
          <div className="modes">{(["jobs","workers"] as const).map(m=><button key={m} aria-pressed={mode===m} onClick={()=>select(m)}>{m==="jobs"?<><BriefcaseBusiness/>Find work</>:<><Users/>Hire workers</>}</button>)}</div>
          <form onSubmit={e=>{e.preventDefault();search()}}>
            <label><Search/><input ref={field} value={q} onChange={e=>setQ(e.target.value)} maxLength={80} aria-label="Job or skill" placeholder={hiring?"Skill or name":"Job title or skill"}/></label>
            <label><MapPin/><input value={city} onChange={e=>setCity(e.target.value)} maxLength={80} aria-label="City or area" placeholder="City or area"/></label>
            <button className="solid">Search <ArrowRight/></button>
          </form>
        </div>
        <div className="portrait"><img src="/tradesman.webp" alt="A tradesman on a construction site" width="960" height="960"/>
          {user?<a href={dashboard}>Go to dashboard →</a>:<a href={hiring?"/register?type=employer":"/register?type=worker"}><span><HardHat/></span><div>{hiring?"Need a team?":"Looking for work?"}<strong>{hiring?"Post a job":"Create a worker profile"} <ArrowRight size={16}/></strong></div></a>}
        </div>
      </div></section>
      {filter && <section className="wrap matches" tabIndex={-1} ref={results} aria-live="polite">
        <button className="reset" onClick={()=>{setQ("");setCity("");select(mode)}}>Clear search</button>
        <h2>{hiring?"Available workers":"Open jobs"}{filter.q && " · "+filter.q}{filter.city && " in "+filter.city}</h2>
        {isFetching ? "Searching…" : isError ? <p>Search is unavailable. <button onClick={()=>refetch()}>Try again</button></p> :
          !data?.items.length ? <p>No matches yet. Try another skill or a wider area.</p> :
          <div className="cards">{data.items.map(r=><a href={"/"+mode+"/"+r.id} key={r.id}>
            <small>{r.category}</small><strong>{r.title} ↗</strong><span>{r.location || "Location hidden"}</span>
            {r.detail && <b>{r.detail} {r.duration && " · "+r.duration}</b>}</a>)}</div>}
        {filter.page>0 && <button onClick={()=>setFilter({...filter,page:filter.page-1})}>← Previous</button>}
        {data?.more && <button onClick={()=>setFilter({...filter,page:filter.page+1})}>Next →</button>}
      </section>}
      <section className="wrap categories" id="available-jobs"><h2>Explore by category</h2>
        <div>{trades.map(([name,Icon])=><button key={name} onClick={()=>search(name)}><Icon/>{name}</button>)}</div>
      </section>
      <section className="wrap guide" id="how-it-works"><h2>How it works</h2>
        <div className="cards"><article><small>01</small><strong>Choose your role</strong>Join as a worker with your skills and area, or as an employer to post work.</article>
        <article><small>02</small><strong>Find a local match</strong>Review wages and duration before applying, or compare applicants and their profiles.</article>
        <article><small>03</small><strong>Agree on the details</strong>Use messages to confirm the location, hours and pay. Never pay a deposit to get a job.</article></div>
      </section>
    </main>
    <footer className="wrap">KaamMitra <a href={user?dashboard:"/register?type=worker"}>{user?"My dashboard":"Join as a worker"} →</a></footer>
  </div>;
}
