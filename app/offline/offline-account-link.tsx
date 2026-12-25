"use client";

import { ArrowUpRight } from "lucide-react";
import { usePublicAccountLink } from "../_components/use-public-account-link";
import styles from "./offline.module.css";

export function OfflineAccountLink() {
  const { href, label } = usePublicAccountLink();
  return (
    <a className={styles.signIn} href={href}>
      {label} <ArrowUpRight size={15} aria-hidden="true" />
    </a>
  );
}
