import type { CSSProperties } from "react";
import { Toaster as Sonner } from "sonner";
import { useAppLang } from "@/lib/app/i18n";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * The short messages of the app, as the toasts of Figma («Toast – Check-in fatto», «Toast – Link invito copiato»): a
 * black pill with white text in Kanit 15, at the bottom, above the tab bar. Sonner's own CSS is not in a layer, so
 * Tailwind classes lose against it: the look goes through its options (`invert` = black), its variables and inline
 * styles. Screen readers read the toasts (sonner's live region), whose name follows the chosen language.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { t } = useAppLang();
  return (
    <Sonner
      className="toaster group"
      position="bottom-center"
      offset={{ bottom: 104 }}
      mobileOffset={{ bottom: 104 }}
      invert
      containerAriaLabel={t.common.toasts}
      style={{ fontFamily: '"Kanit", system-ui, sans-serif', "--border-radius": "1.5rem" } as CSSProperties}
      toastOptions={{ style: { fontSize: "0.9375rem" }, classNames: { title: "font-[400]!" } }}
      {...props}
    />
  );
};

export { Toaster };
