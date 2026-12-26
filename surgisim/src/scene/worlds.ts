import type { ComponentType } from 'react';
import { External } from './External';
import { Laparoscopic } from './Laparoscopic';
import type { SceneData, View } from './registry';

export interface WorldProps {
  scene: SceneData;
  /** Completed manipulations, `type:target[:instrument]`. */
  done: string[];
  /** Nodes that the procedure does not offer. */
  hidden: string[];
}

/** What is drawn for each scene of registry.ts. */
export const worlds: Record<string, Record<View, ComponentType<WorldProps>>> = {
  hepatobiliary: { external: External, laparoscopic: Laparoscopic },
};
