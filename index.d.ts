// App — type definitions
// Faddy Michel <faddymichel@gmail.com> (https://github.com/faddymichel)
// License: The Unlicense

// a manifest is any non-null, non-function object of any class
// every property of it whose name starts with `$` is a service

export type Manifest = object;

// the engine resolves a service by name and forwards the remaining arguments to it
// a missing name, `undefined` and the empty string are the very same request: the default service
// the call is variadic because a nested manifest reads the next argument as the name of a service inside it

export interface Engine {

( name?: string, ... argumentList: unknown[] ): unknown;

// the engine is named after the app at the root, and after the current path inside a service context

readonly name: string;

};

// every function or class service receives this frozen object as its first argument

export interface Context {

// an engine bound to the manifest the service lives in, so siblings are reached by their bare name

readonly $: Engine;

// a plain array copy of the names walked to reach this service, starting with the app name

readonly path: string[];

};

// the options object taken by the constructor and handed to `spawn ( options )`

export interface Options {

// the name of the app, a non-empty string, used as the root of every service path

name?: string;

// the object holding the services of the app, own and inherited alike

manifest: Manifest;

// the map from manifest to app shared by every app of the same tree

cache?: WeakMap<Manifest, App>;

};

export default class App {

constructor ( options: Options );

// the engine: a stable bound function named after the app

get $ (): Engine;

// creates the app wrapping a nested manifest, override it in subclasses with another constructor signature

spawn ( options: Options ): App;

};
