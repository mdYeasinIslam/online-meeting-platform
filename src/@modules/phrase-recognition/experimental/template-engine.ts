import { features } from "./features.ts";
import { predictTemplates, type TemplateModel } from "./templates.ts";
export function templateEngine(model: TemplateModel) {
  return { name: model.version, predict: (frames: Parameters<typeof features>[0]) => predictTemplates(features(frames, model.representation), model), dispose() { /* Tab memory owns private templates; no tensors or media. */ } };
}
