# Stage 1: Build & Publish ASP.NET Core 8 Backend
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

COPY RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend.csproj RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/
RUN dotnet restore RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend.csproj

COPY RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/ RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/
RUN dotnet publish RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend.csproj -c Release -o /app/publish /p:UseAppHost=false

# Stage 2: Runtime Image
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app

# Set Pakistan Standard Time (UTC+5) so DateTime.Today / DateTime.Now match local dates for FYP demo
ENV TZ=Asia/Karachi
ENV ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish .
COPY RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/wwwroot/ ./wwwroot/

# Render supplies PORT dynamically (default 10000)
ENV PORT=10000
EXPOSE 10000

ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://0.0.0.0:${PORT:-10000} dotnet RentUsedHomeProduct-Backend.dll"]
