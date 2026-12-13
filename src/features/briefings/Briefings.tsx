import styles from './Briefings.module.css';
import type { ReactNode } from 'react';

const topics = [
  {
    id: 'ransomware', category: 'DISRUPTION & EXTORTION', title: 'Ransomware and data extortion',
    explanation: 'Ransomware can lock systems or encrypt files. Attackers may also threaten to release information; disruption and data theft are different impacts and either can happen without the other.',
    action: 'Keep protected backups and test restoration. If an incident occurs, seek specialist help and check a backup is clean before restoring it.',
    source: 'Australian Cyber Security Centre · ransomware guidance', url: 'https://www.cyber.gov.au/guidance/learn-about-ransomware',
  },
  {
    id: 'phishing', category: 'SOCIAL ENGINEERING', title: 'Impersonation and stolen access',
    explanation: 'Phishing uses messages or calls to persuade someone to reveal information or grant access. A convincing voice, caller ID or professional-looking message is not proof of identity.',
    action: 'Pause and verify unexpected requests through a trusted contact method. Use unique passwords and multi-factor authentication where available.',
    source: 'Australian Cyber Security Centre · phishing guidance', url: 'https://www.cyber.gov.au/guidance/learn-about-phishing-scams',
  },
  {
    id: 'suppliers', category: 'THIRD-PARTY RISK', title: 'When a supplier is affected',
    explanation: 'A supplier may hold information or provide services for many organisations. Its incident can interrupt customers or expose their information, but the effects differ for each customer.',
    action: 'Understand which suppliers hold sensitive information or have access to systems. Agree on security responsibilities and how incidents will be reported.',
    source: 'Australian Cyber Security Centre · supply chain guidance', url: 'https://www.cyber.gov.au/publication/cyber-supply-chain-risk-management',
  },
  {
    id: 'ai', category: 'EMERGING CAPABILITIES', title: 'AI and convincing scams',
    explanation: 'Generative AI can help produce convincing messages, images or cloned voices. Its availability does not establish that AI was used in a particular incident.',
    action: 'Independently verify unusual payment, access and information requests, even when they appear to come from a familiar person.',
    source: 'Australian Cyber Security Centre · using AI securely', url: 'https://www.cyber.gov.au/publication/small-business-cyber-security-handbook/using-ai-securely-in-your-business',
  },
];
export function Briefings({ helpLink }: { helpLink: ReactNode }) {
  return <section id="threat-briefings" tabIndex={-1} className={styles.briefings} aria-labelledby="briefings-heading">
    <div className={styles.heading}><div><p className="eyebrow">THREAT BASICS / DEFENSIVE GUIDANCE</p><h1 id="briefings-heading">Understand the risks.</h1></div><p>Plain-language starting points for people and organisations. A general explanation does not establish what happened in any individual incident.</p></div>
    <div className={styles.grid}>{topics.map(topic => <article id={topic.id} className={styles.card} key={topic.id}>
      <p className={styles.category}>{topic.category}</p><h3>{topic.title}</h3><p>{topic.explanation}</p><p><strong>What can help:</strong> {topic.action}</p><a href={topic.url}>{topic.source} ↗</a>
    </article>)}</div>
    <p className={styles.note}>Sources checked 12 December 2026. For an actual incident, follow the affected organisation’s verified advice and {helpLink}.</p>
  </section>;
}
