FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY global.json TopProblem.slnx ./
COPY src/TopProblem.Core/TopProblem.Core.csproj src/TopProblem.Core/
COPY src/TopProblem.Infrastructure/TopProblem.Infrastructure.csproj src/TopProblem.Infrastructure/
COPY src/TopProblem.Api/TopProblem.Api.csproj src/TopProblem.Api/
RUN dotnet restore src/TopProblem.Api/TopProblem.Api.csproj
COPY src/ src/
RUN dotnet publish src/TopProblem.Api/TopProblem.Api.csproj -c Release --no-restore -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_HTTP_PORTS=8080
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["dotnet", "TopProblem.Api.dll", "--healthcheck"]
ENTRYPOINT ["dotnet", "TopProblem.Api.dll"]
