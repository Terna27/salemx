import AudioSettings from "./AudioSettings";
import {useEffect,useState} from 'react';
import {request} from '../../../lib/api';

type Settings = {enabled:boolean;daily_limit:number;cooldown_minutes:number};
const path = '/admin/advertising/policy';

export default function DeliverySettings({token}:{token:string}) {
  const [value,setValue]=useState<Settings>();
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [rows,setRows]=useState<{id:number;name:string;views:number;clicks:number;reach:number}[]>([]);
  const [report,setReport]=useState('Loading report…');
  const authorization='Bearer '+token;
  useEffect(()=>{
    let current=true;
    request<typeof rows>('/admin/advertising/performance',{headers:{Authorization:authorization}})
      .then(data=>{if(current){setRows(data);setReport(data.length?'':'No events in the last seven days.')}})
      .catch(()=>{if(current)setReport('Report unavailable.')});
    request<Settings>(path,{headers:{Authorization:authorization}})
      .then(data=>{if(current)setValue(data)})
      .catch(()=>{if(current)setMessage('Could not load delivery settings.')});
    return ()=>{current=false};
  },[authorization]);
  if(!value)return <p role="status">{message||'Loading delivery settings…'}</p>;
  const change=(next:Settings)=>{setValue(next);setMessage('')};
  async function save(){
    setBusy(true);
    try{
      setValue(await request<Settings>(path,{method:'PATCH',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(value)}));
      setMessage('Saved. Changes apply to new ad requests.');
    }catch{setMessage('Could not save. Check the limits and retry.')}
    finally{setBusy(false)}
  }
  return <>
    <form onSubmit={e=>{e.preventDefault();void save()}}>
    <fieldset disabled={busy} style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:18,border:'1px solid #8886',borderRadius:12,padding:20,marginBlock:20}}>
      <legend>Ad delivery</legend>
      <label><input type="checkbox" checked={value.enabled} onChange={e=>change({...value,enabled:e.target.checked})}/> Serve campaign ads</label>
      <label>Impressions per 24 hours <input required type="number" min={1} max={100} value={value.daily_limit||''} onChange={e=>change({...value,daily_limit:Number(e.target.value)})}/></label>
      <label>Minutes between impressions <input required type="number" min={1} max={1440} value={value.cooldown_minutes||''} onChange={e=>change({...value,cooldown_minutes:Number(e.target.value)})}/></label>
      <button type="submit">{busy?'Saving…':'Save settings'}</button>
      <small>Limits apply per campaign for each signed-in account. Turning delivery off stops new requests from receiving ads, including for guests.</small>
      <output>{message}</output>
    </fieldset>
    </form>
    <AudioSettings token={token} />
    <section style={{overflowX:'auto'}}>
      <h3>Campaign performance · Last 7 days</h3>
      {report || <table style={{width:'100%',textAlign:'left'}}>
        <thead><tr><th>Campaign</th><th>Impressions</th><th>Signed-in reach</th><th>Clicks</th><th>CTR</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.id}><td>{r.name} (#{r.id})</td><td>{r.views}</td><td>{r.reach}</td><td>{r.clicks}</td><td>{r.views?(100*r.clicks/r.views).toFixed(2)+'%':'—'}</td></tr>)}</tbody>
      </table>}
      <small>Top 50 campaigns by recorded impressions. These counts are for reporting only.</small>
    </section>
  </>
}
