"use client";

import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { educationPath, radarCreateReportPath } from "@/lib/routes";
import { Brand } from "./brand";
import { landingSections } from "./landing-navigation";
import { usePublicAccountLink } from "./use-public-account-link";
import styles from "../landing-motion.module.css";

export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const { href: accountHref, label: accountLabel } = usePublicAccountLink();
  const scanPlantHref = radarCreateReportPath();

  useEffect(() => {
    if (!open) return;
    const desktop = matchMedia("(min-width: 1101px)");
    const closeDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuButton.current?.focus();
    };
    desktop.addEventListener("change", closeDesktop);
    window.addEventListener("keydown", escape);
    return () => {
      desktop.removeEventListener("change", closeDesktop);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  function goToSection(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(event.currentTarget.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    setOpen(false);
    if (location.hash !== event.currentTarget.hash) {
      window.history.pushState(window.history.state, "", event.currentTarget.hash);
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  }

  return (
    <header className={styles.navbar} data-landing-navbar>
      <a className={styles.skipLink} href="#pengantar">
        Lewati ke konten
      </a>
      <div className={`${styles.container} ${styles.navbarInner}`}>
        <div className={styles.brand}>
          <Brand onVideo />
        </div>
        <nav id={menuId} aria-label="Navigasi beranda" className={styles.navLinks} data-open={open}>
          {landingSections.map(({ href, label }) => (
            <a href={href} key={href} data-landing-link onClick={goToSection}>
              {label}
            </a>
          ))}
          <Link href={educationPath} onClick={() => setOpen(false)}>
            Edukasi
          </Link>
          <Link className={styles.navMobileLink} href={accountHref} prefetch={false} onClick={() => setOpen(false)}>
            {accountLabel}
          </Link>
          <Link className={styles.navMobileLink} href={scanPlantHref} prefetch={false} onClick={() => setOpen(false)}>
            Pindai Tanaman
          </Link>
        </nav>
        <div className={styles.navActions}>
          <Link className={styles.navLogin} href={accountHref} prefetch={false} onClick={() => setOpen(false)}>
            {accountLabel}
          </Link>
          <Link className={styles.navCta} href={scanPlantHref} prefetch={false} onClick={() => setOpen(false)}>
            Pindai Tanaman <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
          <button
            ref={menuButton}
            type="button"
            className={styles.menuButton}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
