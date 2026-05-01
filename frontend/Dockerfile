FROM node:22-alpine

WORKDIR /app

# Install deps first to leverage Docker layer caching
COPY package.json package-lock.json* ./
RUN npm ci

# Code is bind-mounted in dev via docker-compose; the COPY here makes the
# image still usable on its own (e.g. in CI) and unused content is cheap.
COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
