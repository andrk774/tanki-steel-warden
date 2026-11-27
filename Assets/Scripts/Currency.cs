using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public class Currency
{
    public int Amount { get; private set; }
    public event Action CurrencyChanged;

    public Currency()
    {
        LoadCurrency();
    }

    public void LoadCurrency()
    {
        if (PlayerPrefs.HasKey("uMoney"))
        {
            SetCurrency((int)PlayerPrefs.GetInt("uMoney"));
        }
        else
        {
            Amount = 0;
            SaveCurrency();
        }
    }

    public void SaveCurrency()
    {
        PlayerPrefs.SetInt("uMoney", Amount);
    }
    public void AddCurrency(int money)
    {
        Amount = (int)Math.Min(2000000000L, (long)Amount + Math.Max(0,money));
        CurrencyChanged?.Invoke();
    }
    public void SubtractCurrency(int money)
    {
        Amount = Math.Max(0, Amount - Math.Max(0,money));
        CurrencyChanged?.Invoke();
    }
    public void SetCurrency(int money)
    {
        Amount = Math.Max(0, Math.Min(2000000000,money));
        CurrencyChanged?.Invoke();
    }
}
