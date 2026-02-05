export default function Tool(){
  return (
    <div className="card">
      <strong>Calculator</strong>
      <p style={{color:"var(--muted)"}}>
        Enter subscriptions below to calculate totals.
      </p>
      <div>
        <label>Price</label>
        <input placeholder="e.g. 9.99" />
      </div>
    </div>
  );
}
