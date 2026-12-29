/** Bubble stages, smallest first. A Red bubble pops on its next hit. */
export enum BubbleType {
    Blue,
    Yellow,
    Green,
    Red
}

/** A bubble as it stands: its type, plus this while it still has a shell on. */
const SHELL = 4;
export type Stage = number;

export const isTough = (stage: Stage) => stage >= SHELL;
/** What a bubble is, or will be once its shell is off. */
export const coreOf = (stage: Stage): BubbleType => stage % SHELL;
/** Hits needed to pop it. */
export const hitsToPop = (stage: Stage) => BubbleType.Red - coreOf(stage) + (isTough(stage) ? 2 : 1);
