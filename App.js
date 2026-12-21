
import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView
} from 'react-native';

const menu = [
  { id: 1, name: 'Butter Naan', price: 40, category: 'Indian Bread' },
  { id: 2, name: 'Paneer Butter Masala', price: 180, category: 'Main Course' },
  { id: 3, name: 'Veg Biryani', price: 150, category: 'Rice' },
  { id: 4, name: 'Dal Tadka', price: 130, category: 'Main Course' },
  { id: 5, name: 'Tandoori Roti', price: 20, category: 'Indian Bread' },
];

export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <View style={styles.header}>
          <Text style={styles.logo}>🍽 FOOD EXPRESS</Text>
          <Text style={styles.subtitle}>
            Your Favourite Food, Delivered!
          </Text>
        </View>

        <View style={styles.location}>
          <Text style={styles.locationText}>
            📍 Delivering in Navsari, Gujarat
          </Text>
        </View>

        <View style={styles.restaurant}>
          <Text style={styles.restaurantName}>
            Swaad Restaurant
          </Text>
          <Text style={styles.tagline}>
            Swaad aisa jo dil jeet le.
          </Text>
          <Text style={styles.details}>
            ⭐ 4.5  |  25-35 min  |  Indian Food
          </Text>
          <Text style={styles.address}>
            Navsari, Gujarat
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Our Menu</Text>

        {menu.map(item => (
          <View style={styles.menuItem} key={item.id}>
            <View>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.category}>{item.category}</Text>
              <Text style={styles.price}>₹{item.price}</Text>
            </View>

            <TouchableOpacity style={styles.addButton}>
              <Text style={styles.addText}>ADD +</Text>
            </TouchableOpacity>
          </View>
        ))}

        <TouchableOpacity style={styles.orderButton}>
          <Text style={styles.orderText}>VIEW YOUR CART</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>
          FOOD EXPRESS © 2026
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8EB',
  },
  header: {
    backgroundColor: '#681C28',
    padding: 25,
    paddingTop: 35,
  },
  logo: {
    color: '#F5CF79',
    fontSize: 27,
    fontWeight: 'bold',
  },
  subtitle: {
    color: '#FFFFFF',
    marginTop: 8,
    fontSize: 14,
  },
  location: {
    padding: 15,
    backgroundColor: '#F4E6CB',
  },
  locationText: {
    color: '#681C28',
    fontWeight: 'bold',
  },
  restaurant: {
    backgroundColor: '#FFFFFF',
    margin: 15,
    padding: 20,
    borderRadius: 14,
    elevation: 3,
  },
  restaurantName: {
    color: '#681C28',
    fontSize: 23,
    fontWeight: 'bold',
  },
  tagline: {
    color: '#98702C',
    marginTop: 6,
    fontSize: 14,
  },
  details: {
    marginTop: 12,
    color: '#444444',
  },
  address: {
    marginTop: 8,
    color: '#666666',
  },
  sectionTitle: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#681C28',
    marginHorizontal: 18,
    marginTop: 10,
    marginBottom: 10,
  },
  menuItem: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 15,
    marginVertical: 6,
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 2,
  },
  itemName: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#38151A',
  },
  category: {
    color: '#777777',
    marginTop: 4,
  },
  price: {
    color: '#681C28',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 6,
  },
  addButton: {
    borderWidth: 1,
    borderColor: '#681C28',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  addText: {
    color: '#681C28',
    fontWeight: 'bold',
  },
  orderButton: {
    backgroundColor: '#681C28',
    margin: 18,
    padding: 17,
    borderRadius: 12,
    alignItems: 'center',
  },
  orderText: {
    color: '#F5CF79',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footer: {
    textAlign: 'center',
    color: '#777777',
    margin: 20,
  },
});
