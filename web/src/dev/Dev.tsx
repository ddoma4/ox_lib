import { Button, Surface } from "@heroui/react";
import { useEffect, useState } from "react";
import { LibIcon } from "../components/LibIcon";
import { debugData, setMock } from "../nui";
import { examples, rebindExample } from "./examples";
import background from "./interface_background.jpg";

setMock({
  getConfig: () => ({ primaryColor: "blue", primaryShade: 8 }),
  radialTransition: () => true,
  validateInput: ({ value }) => (value === "TAKEN" ? { valid: false, message: "This plate is already registered" } : { valid: true }),
  rebindKey: ({ id, key }) => ({ ok: true, keybinds: rebindExample(id, key) }),
});

/** The `interface_background` component from the Figma file: a stand-in for the game. */
export function InterfaceBackground() {
  return <img src={background} alt="" className="fixed inset-0 -z-10 size-full object-cover" />;
}

/** Browser only: opens every interface with example data. */
export default function Dev() {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let fuel = 80;
    debugData("syncState", { key: "fuel", value: fuel });
    const t = setInterval(() => { fuel = fuel <= 10 ? 80 : fuel - 1; debugData("syncState", { key: "fuel", value: fuel }); }, 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <>
      <InterfaceBackground />
      <div className="fixed bottom-4 left-4 z-[90] flex flex-col items-start gap-2">
        {open && (
          <Surface className="ox-panel flex max-h-[calc(100vh-5rem)] w-64 flex-col gap-3 overflow-y-auto rounded-3xl p-3">
            {examples.map(({ group, items }) => (
              <section key={group} className="flex flex-col gap-0.5">
                <h2 className="px-2 text-xs text-muted">{group}</h2>
                {items.map(({ name, icon, run }) => (
                  <Button key={name} size="sm" variant="ghost" className="w-full justify-start" onPress={run}><LibIcon icon={icon} className="text-muted" />{name}</Button>
                ))}
              </section>
            ))}
          </Surface>
        )}
        <Button size="sm" variant="secondary" onPress={() => setOpen(!open)}><LibIcon icon={open ? "chevron-down" : "flask"} />{open ? "Hide examples" : "Examples"}</Button>
      </div>
    </>
  );
}
