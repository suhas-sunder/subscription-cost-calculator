export default function JsonLd({seo}:{seo:any}){
  return (
    <script type="application/ld+json"
      dangerouslySetInnerHTML={{__html:JSON.stringify({
        "@context":"https://schema.org",
        "@type":"SoftwareApplication",
        "name":seo.title,
        "applicationCategory":"FinanceApplication",
        "operatingSystem":"Web",
        "url":seo.canonicalUrl
      })}}/>
  );
}
