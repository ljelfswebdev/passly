import { certificates } from "../blog/shared.js";
import { juniorLevels } from "../learning/juniors.js";

const themes = new Map([
  [juniorLevels.Starters, ["#AB345D", "#FFB4CA"]],
  [juniorLevels.Movers, ["#00665B", "#61EAC8"]],
  [juniorLevels.Flyers, ["#4F3BAB", "#C1ACFF"]],
  [certificates.a2, ["#A43D19", "#FFAD74"]],
  [certificates.b1, ["#15569C", "#8ADFFF"]],
  [certificates.b2, ["#3039C6", "#DEFF52"]],
  [certificates.c1, ["#612395", "#FFC345"]],
]);
export function examColors(focus) {
  return themes.get(focus) || ["#244EBB", "#FFCB55"];
}
