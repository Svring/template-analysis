import { ChatOpenAI } from "@langchain/openai";

export const model = ({
  apiKey,
  baseURL,
  modelName,
}: {
  apiKey?: string;
  baseURL?: string;
  modelName?: string;
} = {}) =>
  new ChatOpenAI({
    model: process.env.MODEL_NAME || modelName,
    apiKey: process.env.API_KEY || apiKey,
    configuration: {
      baseURL: process.env.BASE_URL || baseURL,
    },
  });
