import type { BikeModel, Category } from '@/types/api';

/**
 * Assembly suggestions from a plate title. Each rule lists title keywords and
 * the category slugs / name words it points to, most specific first; the
 * first rule whose category exists wins.
 */
const RULES: [RegExp, string[]][] = [
  [/kit|consumable|oil\s*(?:&|and)?\s*lub|grease/i, ['consumables', 'oils', 'kits']],
  [/carbur|throttle|fuel\s*inject|air\s*(?:filter|cleaner)|intake|evap|petrol\s*tap|fuel\s*(?:pump|tap)/i, ['fuel-air', 'fuel', 'air']],
  [/clutch|transmission|gear|kick|shift|change\s*drum|starter\s*mechanism/i, ['clutch-transmission', 'transmission', 'clutch']],
  [/brake|hub|caliper|master\s*cylinder|disc|cbs|abs/i, ['brakes', 'brake']],
  [/chain|sprocket|wheel|rim|tyre|tire|tube|spoke/i, ['chain-wheel', 'wheel', 'chain']],
  [/fork|shock|swing\s*arm|suspension|steering/i, ['suspension']],
  [/handle|cable|lever|control|mirror|grip/i, ['controls', 'handlebar']],
  [/lamp|light|wiring|harness|electric|magneto|ignition|coil|switch|meter|speedo|horn|battery|ecu|cdi|spark|starter|indicator/i, ['electricals', 'electrical']],
  [/frame|fender|mudguard|seat|stand|foot\s*rest|step|tank|cover\s*side|side\s*cover|painted|decal|body|fairing|panel|guard|grab|number\s*plate|tool|accessor|fittings|mounting/i, ['frame-body', 'body', 'frame', 'accessories']],
  [/cylinder|piston|crank|cam|valve|head|engine|oil\s*pump|silencer|exhaust|muffler|balancer|cooler|pipe\s*oil|cover\s*(?:generator|magneto|clutch|cylinder)/i, ['engine']],
];

export function suggestCategory(title: string, categories: Category[]): string | null {
  const usable = categories.filter((c) => c.isActive && !c.archivedAt);
  for (const [pattern, targets] of RULES) {
    if (!pattern.test(title)) continue;
    for (const target of targets) {
      const match = usable.find((c) => c.slug === target) ?? usable.find((c) => c.slug.includes(target) || c.name.toLowerCase().includes(target.replace(/-/g, ' ')));
      if (match) return match.id;
    }
  }
  return null;
}

const tokens = (text: string) =>
  text
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !['spc', 'rev', 'pdf', 'bs', 'vi', 'iv', 'apr', 'catalogue', 'parts', 'spare'].includes(t));

/** Best model for a file name / cover hint: most shared words, then shortest name. */
export function suggestModel(hints: (string | null | undefined)[], models: BikeModel[]): BikeModel | null {
  const words = new Set(hints.flatMap((h) => (h ? tokens(h) : [])));
  // "NS 125" in a file name is "NS125" in a model name.
  const joined = new Set([...words].flatMap((w, i, all) => (i + 1 < all.length ? [w + all[i + 1]] : [])));
  let best: { model: BikeModel; score: number } | null = null;
  for (const model of models) {
    if (model.archivedAt) continue;
    const name = tokens(`${model.name}`);
    if (name.length === 0) continue;
    const score = name.filter((t) => words.has(t) || joined.has(t)).length / name.length;
    if (score >= 0.5 && (!best || score > best.score || (score === best.score && model.name.length < best.model.name.length))) best = { model, score };
  }
  return best?.model ?? null;
}
