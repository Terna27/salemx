import { phase, scheduleLabel } from '../../../lib/campaignSchedule';
import { useCampaignClock } from '../../../lib/useCampaignClock';
import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import AdminNav from '../../../components/admin/AdminNav';
import AdminAdsNav from '../../../components/admin/AdminAdsNav';
import {useAuth} from '../../../context/AuthContext';
import {getAdvertiserCampaigns, getAdvertiserCampaign, submitCampaign, activateCampaign} from '../../../lib/adsApi';
import {pauseAdminAdsCampaign} from '../../../lib/adminAdsApi';
import type {AdCampaign,AdCampaignWithDetails} from '../../../types/ads';

function Preview({id,token}:{id:number;token:string}){
  const [data,setData]=useState<AdCampaignWithDetails>();
  const [error,setError]=useState('');
  useEffect(()=>{
    let current=true;
    getAdvertiserCampaign(id,token).then(d=>{if(current)setData(d)})
      .catch(()=>{if(current)setError('Unable to load media.')});
    return ()=>{current=false};
  },[id,token]);
  if(!data)return <p role="status">{error||'Loading campaign…'}</p>;
  return <section>
    <p>{data.placements.map(p=>p.name).join(' · ')||'No placements selected'}</p>
    {!data.creatives.length && <p>Upload a creative before submitting for review.</p>}
    {data.creatives.map(c=><figure key={c.id} style={{margin:'16px 0'}}>
      <figcaption>{c.name} · {c.moderation_status} {c.duration_seconds ? ' · '+c.duration_seconds+'s':''}</figcaption>
      {c.public_url.startsWith('https://') && (c.media_type==='image'
        ? <img src={c.public_url} alt={c.name} style={{maxWidth:'100%',maxHeight:240}}/>
        : c.media_type==='video'? <video src={c.public_url} controls playsInline preload="metadata" style={{maxWidth:'100%',maxHeight:360}}/>
        : <audio src={c.public_url} controls preload="metadata" style={{maxWidth:'100%'}}/>)}
      {c.moderation_reason && <p>{c.moderation_reason}</p>}
    </figure>)}
  </section>
}

export default function InternalCampaigns(){
  const {token,isSuperAdmin}=useAuth();
  if(!token||!isSuperAdmin)return <p>Super admin access required.</p>;
  return <Dashboard token={token} key={token}/>;
}

function Dashboard({token}:{token:string}){
  const now = useCampaignClock();
  const [list,setList]=useState<AdCampaign[]>([]);
  const [reload,refresh]=useState(0);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [selected,select]=useState<number>();
  useEffect(()=>{
    let current=true;
    setLoading(true);
    getAdvertiserCampaigns(token).then(rows=>{
      if(current)setList(rows.filter(c=>c.payment_exempt===true));
    }).catch(err=>{if(current)setMessage(err instanceof Error?err.message:'Unable to load campaigns.')})
      .finally(()=>{if(current)setLoading(false)});
    return ()=>{current=false};
  },[token,reload]);

  async function change(c:AdCampaign,action:'Submit for review'|'Activate'|'Pause'|'Resume'){
    if(busy||!window.confirm(action+' “'+c.name+'”?'))return;
    setBusy(true);
    try{
      if(action==='Pause')await pauseAdminAdsCampaign(token,c.id);
      else if(action==='Submit for review')await submitCampaign(c.id,token);
      else await activateCampaign(c.id,token);
      setMessage('Campaign updated.');select(undefined);refresh(n=>n+1);
    }catch(err){setMessage(err instanceof Error?err.message:'Update failed.')}
    finally{setBusy(false)}
  }
  return <>
    <header className="topbar"><div><p className="eyebrow">SALEM-X ADVERTISING</p><h2>Internal campaigns</h2></div>
      <Link className="text-button" to="/advertiser/campaigns/new">+ New campaign</Link>
    </header>
    <AdminNav/><AdminAdsNav/>
    <p>Use your super admin advertiser profile to schedule a promotion and upload media. Only payment-exempt campaigns appear here. Review is still required.</p>
    <div style={{display:'flex',gap:18,flexWrap:'wrap',alignItems:'center'}}>
      <Link to="/advertiser/dashboard">Advertiser profile</Link>
      <Link to="/admin/advertising/creatives">Review media</Link>
      <Link to="/admin/advertising/campaigns">Review campaigns</Link>
      <button className="text-button" disabled={busy||loading} onClick={()=>{setMessage('');select(undefined);refresh(n=>n+1)}}>Refresh</button>
    </div>
    <p role="status">{loading?'Loading campaigns…':message||(!list.length?'No internal campaigns yet.':'')}</p>
    {!loading&&list.map(c=>{
      const action=phase(c, now)==='expired'?null:c.status==='active'?'Pause':c.status==='draft'?'Submit for review':c.status==='approved'?'Activate':c.status==='paused'?'Resume':null;
      return <article key={c.id} style={{border:'1px solid #8886',borderRadius:14,padding:20,marginBlock:16}}>
        <small>#{c.id} · {scheduleLabel(c, now)} · Payment exempt</small>
        <h3>{c.name}</h3>
        <p>{c.start_date?new Date(c.start_date).toLocaleString():'On activation'} → {c.end_date?new Date(c.end_date).toLocaleString():'No end date'}</p>
        {c.rejection_reason&&<p>{c.rejection_reason}</p>}
        <div style={{display:'flex',gap:16,alignItems:'center',flexWrap:'wrap'}}>
          <Link to={'/advertiser/campaigns/'+c.id}>View campaign</Link>
          {['expired','completed'].includes(phase(c, now)) &&
            <Link to={'/advertiser/campaigns/new?renew='+c.id}>Renew as new campaign</Link>}
          <button className="text-button" aria-expanded={selected===c.id} onClick={()=>select(selected===c.id?undefined:c.id)}>{selected===c.id?'Close preview':'Preview media'}</button>
          {action && <button className="text-button" disabled={busy} onClick={()=>void change(c,action)}>{action}</button>}
        </div>
        {selected===c.id&&<Preview id={c.id} token={token}/>}
      </article>
    })}
  </>;
}
