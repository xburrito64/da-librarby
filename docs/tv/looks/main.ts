// @ts-expect-error let out by build.mjs
import { blackCat } from "../../../src/theme/hollow/scene";
import { looks } from "./scenes";
Object.assign(window, { LOOKS: looks, CAT: blackCat });
