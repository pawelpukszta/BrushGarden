// Types for the vendored libraries in vendor/ that are not typed in the repo. Types only: the browser never loads this file.
// Only the part of each API the game uses. The full types ship with the npm packages (tweakpane, @tweakpane/plugin-essentials).

declare module 'tweakpane' {
  export interface BladeApi {
    readonly element: HTMLElement;
    hidden: boolean;
  }
  export interface BindingApi extends BladeApi {
    label: string | undefined;
    /** Read the bound value again; for a monitor with interval 0, also takes one sample. */
    refresh(): void;
  }
  export interface ButtonApi extends BladeApi {
    title: string;
    on(event: 'click', handler: () => void): ButtonApi;
  }
  export interface BindingParams {
    label?: string;
    min?: number;
    max?: number;
    step?: number;
    format?: (value: number) => string;
    readonly?: boolean;
    /** 'graph' draws a number monitor as a line over time. */
    view?: string;
    rows?: number;
    multiline?: boolean;
    bufferSize?: number;
    /** Milliseconds between monitor samples; 0 = only on refresh(). */
    interval?: number;
  }
  export interface FolderApi extends BladeApi {
    title: string | undefined;
    expanded: boolean;
    addBinding<T extends object>(target: T, key: keyof T & string, params?: BindingParams): BindingApi;
    addFolder(params: { title: string; expanded?: boolean }): FolderApi;
    addButton(params: { title: string; label?: string }): ButtonApi;
    addBlade(params: { view: string; [param: string]: unknown }): BladeApi;
    addTab(params: { pages: { title: string }[] }): TabApi;
    /** Fires when any binding inside changes, by the user or by refresh(). */
    on(event: 'change', handler: () => void): FolderApi;
    refresh(): void;
  }
  export interface TabApi extends BladeApi {
    readonly pages: FolderApi[];
  }
  export interface Pane extends FolderApi {
    registerPlugin(bundle: unknown): void;
    dispose(): void;
  }
  export const Pane: new (params?: { container?: HTMLElement; title?: string; expanded?: boolean }) => Pane;

  /** The 'fpsgraph' blade of @tweakpane/plugin-essentials. Call begin() and end() around every frame. */
  export interface FpsGraphApi extends BladeApi {
    readonly fps: number | null;
    begin(): void;
    end(): void;
  }
}

declare module '@tweakpane/plugin-essentials' {
  export const id: string;
}
