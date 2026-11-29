import styles from "../landing-motion.module.css";

export function LandingBotanical() {
  return (
    <div className={styles.organicDivider} aria-hidden="true" data-organic-divider>
      <div className={styles.organicFields}>
        <div className={`${styles.organicLayer} ${styles.organicBack}`} data-botanical="back" />
        <div className={`${styles.organicLayer} ${styles.organicMiddle}`} data-botanical="middle" />
        <div className={styles.organicHarvest} data-botanical="harvest">
          <div className={styles.riceLeft}>
            <span className={styles.riceOuter} />
            <span className={styles.riceInner} />
          </div>
          <div className={styles.riceRight}>
            <span className={styles.riceOuter} />
            <span className={styles.riceInner} />
          </div>
        </div>
      </div>
      <div className={`${styles.organicLayer} ${styles.organicFront}`} data-botanical="front" />
      <div className={styles.organicSoftLeaves} />
    </div>
  );
}
