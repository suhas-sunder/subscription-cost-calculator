export default function FAQ({ faqs }:{faqs:{q:string;a:string}[]}){
  return (
    <section className="card" style={{marginTop:16}}>
      <strong>FAQ</strong>
      {faqs.map(f=> <p key={f.q}><b>{f.q}</b><br/>{f.a}</p>)}
    </section>
  );
}
