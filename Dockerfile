FROM mcr.microsoft.com/dotnet/sdk:10.0.401 AS build
ARG PROJECT=BrandTracker.Web
WORKDIR /source
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/ ./src/
COPY fixtures/ ./fixtures/
RUN dotnet restore src/${PROJECT}/${PROJECT}.csproj --locked-mode
RUN dotnet publish src/${PROJECT}/${PROJECT}.csproj -c Release --no-restore -o /out /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
ARG PROJECT=BrandTracker.Web
ENV APP_DLL=${PROJECT}.dll
ENV ASPNETCORE_HTTP_PORTS=8080
WORKDIR /app
COPY --from=build /out/ ./
COPY certs/global-bundle.pem ./certs/global-bundle.pem
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod 555 /app/docker-entrypoint.sh
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["/app/docker-entrypoint.sh"]
