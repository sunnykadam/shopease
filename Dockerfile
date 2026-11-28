# One image = the whole app: Express serves the API and the built React files.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev
COPY server ./server
COPY src/utils/pricing.js ./src/utils/pricing.js
COPY --from=build /app/dist ./dist
EXPOSE 3000
USER node
CMD ["node", "server/index.js"]
