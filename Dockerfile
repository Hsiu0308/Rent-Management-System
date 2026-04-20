FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update -y \
	&& apt-get install -y --no-install-recommends openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY . .
RUN NEXT_DISABLE_SWC_DOWNLOAD=1 npx prisma generate && NEXT_DISABLE_SWC_DOWNLOAD=1 npm run build

EXPOSE 3000

CMD ["npm", "run", "start"]
