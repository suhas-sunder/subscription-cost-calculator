export default function BaseStyles() {
  return (
    <style>{`
:root{
  --ink:#0B1B2B;
  --teal:#0F766E;
  --bg:#F7FAFD;
  --border:#E2E8F0;
  --muted:#475569;
}

*{box-sizing:border-box}
body{
  margin:0;
  font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;
  color:var(--ink);
  background:#fff;
}

.container{max-width:960px;margin:0 auto;padding:16px}

.hero{
  background:var(--bg);
  border-bottom:1px solid var(--border);
}

.pill{
  display:inline-block;
  background:#e6fffa;
  color:#065f46;
  padding:6px 10px;
  border-radius:999px;
  font-size:12px;
  font-weight:700;
  margin-bottom:8px;
}

.h1{
  margin:8px 0 12px;
  font-size:32px;
  font-weight:900;
}

.card{
  border:1px solid var(--border);
  border-radius:14px;
  padding:14px;
  background:#fff;
}

button{cursor:pointer}

input,select{
  width:100%;
  padding:10px;
  border:1px solid var(--border);
  border-radius:10px;
}
`}</style>
  );
}
