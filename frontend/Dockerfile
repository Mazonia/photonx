# Multi-stage build for PhotonX React frontend
FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# The nginx stage proxies /api to the backend container, so use live data.
ENV VITE_STATIC_MODE=false
RUN npm run build

# Production server stage
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 5173

CMD ["nginx", "-g", "daemon off;"]

