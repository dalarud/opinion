import { elpriskollen } from "./elpriskollen";
import { comviq, hallon, tele2, telia } from "./mobile";
import { refunder } from "./refunder";
import type { OfferSource } from "./types";

/** Refunder ligger sist eftersom den söker på leverantörer från de andra. */
export const SOURCES: OfferSource[] = [elpriskollen, hallon, comviq, tele2, telia, refunder];
