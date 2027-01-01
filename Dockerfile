# =============================================================================
# مؤسسة السنابل للتربية والتعليم الأولي — Sanabel Préscolaire
# Dockerfile إنتاجي نظيف يحافظ على npm ci دون قفل /app/node_modules/.cache
# =============================================================================

FROM node:22-alpine

WORKDIR /app

# نسخ ملفات الحزم أولاً للاستفادة من طبقات البناء
COPY package.json package-lock.json ./

# تثبيت نظيف عبر npm ci دون أي mount داخل node_modules
RUN npm ci --no-audit --no-fund

# نسخ ملفات المشروع (المستبعدات محمية عبر .dockerignore)
COPY . .

# بناء الواجهة الإنتاجية (TypeScript + Vite)
RUN npm run build

# تقليل حجم الحاوية بإزالة حزم التطوير فقط بعد اكتمال البناء
RUN npm prune --omit=dev

ENV NODE_ENV=production
ENV HOST=0.0.0.0

EXPOSE 3001

CMD ["npm", "start"]
