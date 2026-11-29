"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { usePublicAccountLink } from "../_components/use-public-account-link";
import styles from "./education.module.css";

export function EducationAccountLink() {
  const { href, label } = usePublicAccountLink();
  return (
    <Link className={styles.signIn} href={href} prefetch={false}>
      {label} <ArrowUpRight size={15} aria-hidden="true" />
    </Link>
  );
}
