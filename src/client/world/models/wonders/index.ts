import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import type { Mesh } from "../kit/Mesh";
import {
  colosseum,
  colossus,
  greatLibrary,
  greatPyramid,
  stonehenge,
} from "./Ancient";
import { bigBen, cristoRedentor, eiffelTower, goldenGate } from "./Industrial";
import {
  angkorWat,
  forbiddenCity,
  greatWall,
  machuPicchu,
  tajMahal,
} from "./Medieval";
import { himejiCastle, saintBasils } from "./Renaissance";
import {
  apolloProgram,
  manhattanProject,
  spaceElevator,
  sydneyOpera,
} from "./Space";

const MAKERS: Record<WonderId, (m: Mesh) => void> = {
  stonehenge,
  great_pyramid: greatPyramid,
  great_library: greatLibrary,
  colossus,
  colosseum,
  great_wall: greatWall,
  angkor_wat: angkorWat,
  machu_picchu: machuPicchu,
  forbidden_city: forbiddenCity,
  taj_mahal: tajMahal,
  himeji_castle: himejiCastle,
  saint_basils: saintBasils,
  big_ben: bigBen,
  eiffel_tower: eiffelTower,
  cristo_redentor: cristoRedentor,
  golden_gate: goldenGate,
  sydney_opera: sydneyOpera,
  manhattan_project: manhattanProject,
  apollo_program: apolloProgram,
  space_elevator: spaceElevator,
};

export const wonder = (m: Mesh, id: WonderId): void => MAKERS[id](m);
