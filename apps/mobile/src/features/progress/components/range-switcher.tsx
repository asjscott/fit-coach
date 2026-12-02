import { Segmented } from "@/components/segmented";
import { type ChartRange, RANGE_OPTIONS } from "../chart";

// The 3 months | 6 months | All switcher every Progress chart shares, All by default (spec #214 stories 15 and 52)
export function RangeSwitcher({ range, onChange }: { range: ChartRange; onChange: (range: ChartRange) => void }) {
  return <Segmented options={RANGE_OPTIONS} value={range} onChange={onChange} />;
}
