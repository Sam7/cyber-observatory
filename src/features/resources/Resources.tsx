import styles from './Resources.module.css';

const services = [
  { area: 'AUSTRALIA', name: 'Australian Cyber Security Centre', text: 'Recovery steps and cybercrime reporting.', url: 'https://www.cyber.gov.au/guidance/recover-from-a-data-breach' },
  { area: 'AUSTRALIA', name: 'OAIC', text: 'Privacy guidance for people affected by a breach.', url: 'https://www.oaic.gov.au/privacy/your-privacy-rights/data-breaches/act-quickly-if-youre-affected-by-a-data-breach' },
  { area: 'AUSTRALIA', name: 'Scamwatch', text: 'Get help and report a scam.', url: 'https://www.scamwatch.gov.au/stop-check-protect/what-to-do-if-youve-been-scammed' },
  { area: 'NEW ZEALAND', name: 'NCSC · Own Your Online', text: 'Help and reporting for online incidents.', url: 'https://www.ownyouronline.govt.nz/personal/get-help-now/' },
  { area: 'NEW ZEALAND', name: 'Privacy Commissioner', text: 'Protect your information and learn about privacy rights.', url: 'https://www.privacy.org.nz/your-rights/protect-your-personal-information/' },
  { area: 'AUSTRALIA & NEW ZEALAND', name: 'IDCARE', text: 'Identity and cyber support.', url: 'https://www.idcare.org/get_help/individual-get-help-form' },
  { area: 'BREACH CHECKING', name: 'Have I Been Pwned', text: 'Check an email address against breaches known to this service.', url: 'https://haveibeenpwned.com/' },
];
export function Resources() {
  return <section id="protect-yourself" tabIndex={-1} className={styles.resources} aria-labelledby="resources-heading">
    <div className={styles.heading}><div><p className="eyebrow">PRACTICAL GUIDANCE / ANZ</p><h1 id="resources-heading">Concerned about a breach?</h1></div><p>The right response depends on what information was exposed. Start with the affected organisation’s verified notice and follow its advice.</p></div>
    <ol className={styles.steps}>
      <li><strong>Check the source.</strong> Visit the organisation’s website or app directly. Treat unexpected messages and links with care.</li>
      <li><strong>Secure accounts.</strong> Change exposed or reused passwords to unique ones and enable multi-factor authentication where available.</li>
      <li><strong>Protect your finances.</strong> If financial information is involved, contact your bank using a trusted number and report unfamiliar transactions.</li>
    </ol>
    <p className={styles.context}>These general steps draw on <a href="https://www.cyber.gov.au/guidance/recover-from-a-data-breach">Australian Cyber Security Centre guidance</a> and <a href="https://www.privacy.org.nz/your-rights/protect-your-personal-information/">New Zealand Privacy Commissioner guidance</a>. Follow incident-specific advice as well.</p>
    <h3>Find help and report</h3><div className={styles.grid}>{services.map(service => <article key={service.name} className={styles.card}><span>{service.area}</span><h4><a href={service.url}>{service.name} ↗</a></h4><p>{service.text}</p></article>)}</div>
    <p className={styles.context}>Breach-checking services are incomplete: no result does not prove your information is safe. This site does not ask for or check your email address.</p>
  </section>;
}
