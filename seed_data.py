from app.seeding import seed_database

if __name__ == "__main__":
    result = seed_database(days=60)
    print("AUVORA demonstration inventory seed completed.")
    for category, count in result.items():
        print(f"{category.capitalize()} inserted: {count}")
    print("All sample operators, fares, routes and inventory are simulated demonstration data.")
