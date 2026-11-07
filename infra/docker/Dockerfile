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

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_HTTP_PORTS=8080
RUN mkdir -p /app/state && chown "$APP_UID" /app/state
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["dotnet", "TopProblem.Api.dll", "--healthcheck"]
ENTRYPOINT ["dotnet", "TopProblem.Api.dll"]
