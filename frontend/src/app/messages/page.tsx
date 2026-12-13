import { ClubIcon } from "@/components/ClubIcon";
import styles from "@/components/conversations/ConversationViews.module.css";

export const metadata = { title: "Zprávy" };

export default function MessagesPage() {
  return <div className={styles.placeholder}>
    <span className={styles.placeholderIcon}><ClubIcon name="chat" /></span>
    <h2>Vyberte konverzaci</h2>
    <p>Otevřete konverzaci ze seznamu nebo založte novou.</p>
  </div>;
}
