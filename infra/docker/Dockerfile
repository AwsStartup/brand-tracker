FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY global.json BrandTracker.slnx Directory.Build.props ./
COPY backend/src/TopProblem.Core/TopProblem.Core.csproj backend/src/TopProblem.Core/
COPY backend/src/TopProblem.Infrastructure/TopProblem.Infrastructure.csproj backend/src/TopProblem.Infrastructure/
COPY backend/src/TopProblem.Api/TopProblem.Api.csproj backend/src/TopProblem.Api/
RUN dotnet restore backend/src/TopProblem.Api/TopProblem.Api.csproj
COPY backend/src/ backend/src/
COPY frontend/public/ frontend/public/
COPY THIRD_PARTY_NOTICES.md ./
RUN dotnet publish backend/src/TopProblem.Api/TopProblem.Api.csproj -c Release --no-restore -o /app/publish /p:UseAppHost=false

FROM node:24-bookworm-slim AS native-node

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=native-node /usr/local/ /usr/local/
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && \
    curl -fsSL --retry 3 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o /tmp/rds-global-bundle.pem && \
    awk 'BEGIN{c=0} /BEGIN CERTIFICATE/{c++; f=sprintf("/usr/local/share/ca-certificates/aws-rds-%03d.crt", c)} f{print > f} /END CERTIFICATE/{close(f); f=""}' /tmp/rds-global-bundle.pem && \
    rm -f /tmp/rds-global-bundle.pem && \
    update-ca-certificates && \
    rm -rf /var/lib/apt/lists/*
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/brandtracker-browsers
ENV LiveResearch__BrowserScript=/app/tools/native-search/search.cjs \
    LiveResearch__SessionDirectory=/app/state/native-search
COPY tools/native-search/package.json tools/native-search/package-lock.json /app/tools/native-search/
RUN npm ci --omit=dev --prefix /app/tools/native-search && \
    /app/tools/native-search/node_modules/.bin/playwright install --with-deps --only-shell chromium && \
    rm -rf /var/lib/apt/lists/* /root/.npm
COPY tools/native-search/*.cjs /app/tools/native-search/
COPY --from=build /app/publish .
ENV ASPNETCORE_HTTP_PORTS=8080
RUN mkdir -p /app/state/native-search && chown -R "$APP_UID" /app/state
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["dotnet", "TopProblem.Api.dll", "--healthcheck"]
ENTRYPOINT ["dotnet", "TopProblem.Api.dll"]
